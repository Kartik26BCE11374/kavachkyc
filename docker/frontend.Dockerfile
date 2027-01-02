# KavachKYC UI: Vite build, then a static server that proxies /api to the backend.
FROM node:22-alpine AS build

WORKDIR /app

COPY src/frontend/package.json src/frontend/package-lock.json ./
RUN npm ci --no-fund --no-audit

COPY src/frontend/ ./
RUN npm run build


FROM nginx:1.29-alpine

# Nginx config is written here instead of a separate file so the image stays self-contained.
RUN printf '%s\n' \
  'server {' \
  '    listen 8080;' \
  '    server_name _;' \
  '    root /usr/share/nginx/html;' \
  '    index index.html;' \
  '    client_max_body_size 2m;' \
  '' \
  '    add_header X-Content-Type-Options "nosniff" always;' \
  '    add_header X-Frame-Options "DENY" always;' \
  '    add_header Referrer-Policy "no-referrer" always;' \
  '    add_header Permissions-Policy "geolocation=(), microphone=(), camera=(self), payment=()" always;' \
  '    add_header Content-Security-Policy "default-src '"'"'self'"'"'; img-src '"'"'self'"'"' data: blob:; style-src '"'"'self'"'"' '"'"'unsafe-inline'"'"' https://fonts.googleapis.com; font-src '"'"'self'"'"' data: https://fonts.gstatic.com; script-src '"'"'self'"'"'; connect-src '"'"'self'"'"'; frame-ancestors '"'"'none'"'"'; base-uri '"'"'self'"'"'; form-action '"'"'self'"'"'; object-src '"'"'none'"'"'" always;' \
  '' \
  '    location /api/live/ {' \
  '        proxy_pass http://backend:8000;' \
  '        proxy_http_version 1.1;' \
  '        proxy_set_header Connection "";' \
  '        proxy_buffering off;' \
  '        proxy_read_timeout 1h;' \
  '        proxy_set_header Host $host;' \
  '        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;' \
  '        proxy_set_header X-Forwarded-Proto $scheme;' \
  '    }' \
  '' \
  '    location /api/ {' \
  '        proxy_pass http://backend:8000;' \
  '        proxy_http_version 1.1;' \
  '        proxy_set_header Host $host;' \
  '        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;' \
  '        proxy_set_header X-Forwarded-Proto $scheme;' \
  '    }' \
  '' \
  '    location / {' \
  '        try_files $uri $uri/ /index.html;' \
  '    }' \
  '}' \
  > /etc/nginx/conf.d/default.conf

COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
