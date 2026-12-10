FROM eclipse-temurin:17-jdk

WORKDIR /app

COPY src/ src/
COPY public/ public/
COPY data/ data/

RUN mkdir -p out && javac -encoding UTF-8 -d out src/JsonUtil.java src/Database.java src/Main.java

EXPOSE 10000

CMD ["sh", "-c", "java -cp out Main ${PORT:-10000}"]
