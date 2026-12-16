# The menu and its server in one small image. No packages to install: plain Node.
FROM node:22-alpine
WORKDIR /app
COPY server.mjs ./
COPY site ./site
# What the owner publishes is kept in /data, outside the image.
RUN mkdir /data && chown node:node /data
ENV PORT=8080 DATA_DIR=/data TRUST_PROXY=1 QUIET=1
VOLUME /data
EXPOSE 8080
USER node
CMD ["node", "server.mjs"]
