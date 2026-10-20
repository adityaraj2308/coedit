package dev.coedit;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class CoEditApplication {
  public static void main(String[] args) {
    SpringApplication.run(CoEditApplication.class, args);
  }
}
