# Telefon- und WhatsApp-Dienst von termdeck
FROM node:22-alpine
RUN apk add --no-cache ffmpeg tini
WORKDIR /app
COPY fish.js ./
COPY telefon ./telefon
# Feste Fassungen, ohne Installationsskripte
RUN mkdir /lib-wa && cd /lib-wa && echo '{"private":true}' > package.json && npm install --ignore-scripts --no-audit --no-fund --legacy-peer-deps --save-exact $(node -p "require('/app/telefon/wa.js').PACKS.join(' ')") && mkdir /daten && chown node:node /daten
USER node
ENV DIENST_DATEN=/daten DIENST_LIB=/lib-wa
ENTRYPOINT ["tini", "--"]
CMD ["node", "/app/telefon/dienst.js"]
HEALTHCHECK --interval=30s --timeout=4s CMD test -S /daten/dienst.sock || exit 1
