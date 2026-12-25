# Raum-Server von termdeck: keine Abhängigkeiten, läuft als einfacher Benutzer
FROM node:22-alpine
WORKDIR /app
COPY server.js ./
COPY web ./web
RUN mkdir /daten && chown node:node /daten
USER node
ENV RAUM_DATEN=/daten RAUM_HOST=0.0.0.0 RAUM_PORT=8090
EXPOSE 8090
HEALTHCHECK --interval=30s --timeout=4s --start-period=5s CMD wget -qO- http://127.0.0.1:8090/gesund || exit 1
CMD ["node", "server.js"]
