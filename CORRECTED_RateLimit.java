package com.speedshift.api.security;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * ✅ FAILLE #5 FIXÉE: Annotation pour appliquer le rate limiting
 * Utilisation: @RateLimit(requestsPerMinute = 5)
 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface RateLimit {
    int requestsPerMinute() default 10;
}
