package com.speedshift.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class ProfileDtos {

    public record ProfileResponse(String email, String firstName, String lastName, String phone) {}

    public record ProfileUpdate(
        @NotBlank @Size(max = 120) String firstName,
        @NotBlank @Size(max = 120) String lastName,
        @NotBlank @Size(max = 25) String phone
    ) {}
}
