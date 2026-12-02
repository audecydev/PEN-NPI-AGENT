FROM node:22-slim
WORKDIR /app
# CadQuery for STEP export (optional; drop these two lines to keep the image small)
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pip libgl1 libglib2.0-0 && rm -rf /var/lib/apt/lists/* \
 && pip3 install --break-system-packages --no-cache-dir cadquery
COPY package.json ./
RUN npm install --omit=optional --no-audit --no-fund
COPY . .
RUN node build.mjs
ENV PORT=8080 DATA_DIR=/data
VOLUME /data
EXPOSE 8080
CMD ["node","server.mjs"]
