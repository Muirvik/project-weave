FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
# The image fills in WEAVE_PROXY at the start. The filter keeps nginx's own variables.
ENV WEAVE_PROXY=127.0.0.1 NGINX_ENVSUBST_FILTER=^WEAVE_PROXY$
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
RUN chmod -R a+rX /usr/share/nginx/html /etc/nginx/templates
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
