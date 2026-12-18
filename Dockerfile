FROM nginx:alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html README.md /usr/share/nginx/html/
COPY assets /usr/share/nginx/html/assets/
COPY data /usr/share/nginx/html/data/
COPY src /usr/share/nginx/html/src/
COPY styles /usr/share/nginx/html/styles/

EXPOSE 80
