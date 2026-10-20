FROM gradle:8.14.3-jdk21 AS build
USER root
RUN mkdir -p /src && chown gradle:gradle /src
WORKDIR /src
USER gradle
COPY --chown=gradle:gradle backend/ .
RUN gradle --no-daemon :coedit-app:bootJar -x test
FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S coedit && adduser -S coedit -G coedit
WORKDIR /app
COPY --from=build /src/coedit-app/build/libs/coedit.jar /app/coedit.jar
USER coedit
EXPOSE 8080 9090
ENTRYPOINT ["java","-XX:MaxRAMPercentage=70","-XX:+ExitOnOutOfMemoryError","-jar","/app/coedit.jar"]
