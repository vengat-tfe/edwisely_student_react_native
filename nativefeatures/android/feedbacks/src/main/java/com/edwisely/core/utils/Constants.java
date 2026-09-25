package com.edwisely.core.utils;

public class Constants {
    public static final int ErrorCode500 = 500;
    // Strings on purpose: the feedback flow compares JSON "status" via equalsIgnoreCase.
    // (The original app defines ErrorCode400 = "401" as well; kept identical to preserve behavior.)
    public static final String ErrorCode401 = "401";
    public static final String ErrorCode400 = "401";
    public static final int SuccessCode200 = 200;
}
