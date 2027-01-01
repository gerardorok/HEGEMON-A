# Servidor de Hegemonía: el juego ya construido (jugar.html) y las salas en línea. Sin dependencias que instalar.
FROM node:22-alpine
WORKDIR /juego
COPY package.json servidor.mjs jugar.html ./
COPY src ./src
# Las partidas se guardan aquí: monta un volumen en /datos para que sobrevivan a un cambio de versión
ENV PORT=8080 SALAS=/datos
RUN mkdir /datos && chown node /datos
USER node
EXPOSE 8080
CMD ["node", "servidor.mjs"]
