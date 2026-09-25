package com.edwisely.core.network;

import static com.edwisely.core.config.ConfigValues.APP_ENVIRONMENT;

import com.edwisely.core.config.ConfigValues;

public class ApiEndPoints {

    /* SEMESTER_FEEDBACK flow — built from the RUNTIME legacy base URL (set via setSession),
     * so a staging build hits the staging server. Methods, not constants, because the base
     * is not known until the RN bridge configures the session. */
    public static String URL_SEM_FEEDBACK_GET_QUESTIONS() {
        return ConfigValues.baseUrlNoSlash() + "/semester_feedback/v2/getSemesterFeedback";
    }

    public static String URL_SEM_FEEDBACK_SUBMIT() {
        return ConfigValues.baseUrlNoSlash() + "/semester_feedback/v2/submitFeedback";
    }

    public final static String COURSE_REG_GET_COUNTS =
            "https://74y5swqp16.execute-api.ap-south-1.amazonaws.com/" + APP_ENVIRONMENT + "/getCourseRegistrationCacheData";
    public final static String COURSE_REG_UPDATE_COUNTS =
            "https://74y5swqp16.execute-api.ap-south-1.amazonaws.com/" + APP_ENVIRONMENT + "/updateCourseRegistrationCacheData";
    public final static String COURSE_REG_UPDATE_INDIVIDUALLY_REOPENED_STATUS =
            "https://74y5swqp16.execute-api.ap-south-1.amazonaws.com/" + APP_ENVIRONMENT + "/update_student_active_status";
}
