docker rm -f sdb sauth srest >/dev/null 2>&1
S=super-secret-jwt-token-with-at-least-32-characters
docker run -d --name sdb --network host -e POSTGRES_PASSWORD=pw -e JWT_SECRET=$S supabase/postgres:17.12.0.013 >/dev/null
for i in $(seq 40); do docker exec sdb psql -U postgres -h 127.0.0.1 -c 'select 1' >/dev/null 2>&1 && break; sleep 1; done; sleep 4
docker exec -e PGPASSWORD=pw sdb psql -U supabase_admin -h 127.0.0.1 postgres -c "alter role authenticator password 'pw'; alter role supabase_auth_admin password 'pw';" 
docker run -d --name sauth --network host -e GOTRUE_API_HOST=0.0.0.0 -e GOTRUE_API_PORT=9999 -e API_EXTERNAL_URL=http://localhost:8200/auth/v1 -e GOTRUE_DB_DRIVER=postgres -e GOTRUE_DB_DATABASE_URL=postgres://supabase_auth_admin:pw@127.0.0.1:5432/postgres -e GOTRUE_SITE_URL=http://localhost:8200 -e GOTRUE_JWT_SECRET=$S -e GOTRUE_JWT_EXP=3600 -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_MAILER_AUTOCONFIRM=true supabase/gotrue:v2.200.0 >/dev/null
sleep 6
docker run -d --name srest --network host -e PGRST_DB_URI=postgres://authenticator:pw@127.0.0.1:5432/postgres -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET=$S -e PGRST_DB_MAX_ROWS=1000 postgrest/postgrest:v16.8 >/dev/null
P="docker exec -i -e PGPASSWORD=pw sdb psql -U postgres -h 127.0.0.1 -v ON_ERROR_STOP=1 -q postgres"
$P < supabase/migrations/20261227000000_init.sql && $P < supabase/seed.sql && echo schema ok
docker restart srest >/dev/null; sleep 3
curl -s localhost:9999/health; docker logs sauth 2>&1 | tail -2 | cut -c1-200; curl -s localhost:3000/problems | head -c 200
