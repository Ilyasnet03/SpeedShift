package com.speedshift.api.service;

/** Normalisation des numéros marocains : « 06 12 34 56 78 » → « +212612345678 ». */
public final class PhoneNumbers {

    private static final String MOROCCAN_MOBILE = "(?:\\+212|0)[67][0-9]{8}";

    private PhoneNumbers() {}

    public static String normalizeMoroccan(String phone) {
        String digits = phone.replaceAll("[^0-9+]", "");
        if (digits.startsWith("00212")) {
            digits = "+" + digits.substring(2);
        }
        if (digits.startsWith("0")) {
            return "+212" + digits.substring(1);
        }
        return digits;
    }

    /** Vrai pour un mobile marocain (06/07 ou +212 6/7), espaces et tirets tolérés. */
    public static boolean isMoroccanMobile(String phone) {
        if (phone == null) return false;
        String digits = phone.replaceAll("[\\s.\\-()]", "");
        if (digits.startsWith("00212")) digits = "+" + digits.substring(2);
        return digits.matches(MOROCCAN_MOBILE);
    }
}
