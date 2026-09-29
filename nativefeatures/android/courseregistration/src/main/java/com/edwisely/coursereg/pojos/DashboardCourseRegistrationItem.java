package com.edwisely.coursereg.pojos;

import androidx.annotation.NonNull;

import com.google.gson.annotations.SerializedName;

public class DashboardCourseRegistrationItem {

    @SerializedName("start_time")
    private String startTime;

    @SerializedName("data_populated")
    private int dataPopulated;

    @SerializedName("end_time")
    private String endTime;

    @SerializedName("registrations_closed")
    private int registrationsClosed;

    @SerializedName("enrollment_status")
    private int enrollmentStatus;

    @SerializedName("current_server_time")
    private String currentServerTime;

    @SerializedName("should_display_course_registration")
    private int shouldDisplayCourseRegistration;

    @SerializedName("individually_reopened")
    private int individuallyReopened;

    @SerializedName("performance_band")
    private int performanceBandId;

    @SerializedName("academic_year_id")
    private int academicYearId;

    @SerializedName("division_id")
    private int divisionId;

    public void setStartTime(String startTime) {
        this.startTime = startTime;
    }

    public String getStartTime() {
        return startTime;
    }

    public void setDataPopulated(int dataPopulated) {
        this.dataPopulated = dataPopulated;
    }

    public int getDataPopulated() {
        return dataPopulated;
    }

    public void setEndTime(String endTime) {
        this.endTime = endTime;
    }

    public String getEndTime() {
        return endTime;
    }

    public void setRegistrationsClosed(int registrationsClosed) {
        this.registrationsClosed = registrationsClosed;
    }

    public int getRegistrationsClosed() {
        return registrationsClosed;
    }

    public void setEnrollmentStatus(int enrollmentStatus) {
        this.enrollmentStatus = enrollmentStatus;
    }

    public int getEnrollmentStatus() {
        return enrollmentStatus;
    }

    public String getCurrentServerTime() {
        return currentServerTime;
    }

    public void setCurrentServerTime(String currentServerTime) {
        this.currentServerTime = currentServerTime;
    }

    public int getShouldDisplayCourseRegistration() {
        return shouldDisplayCourseRegistration;
    }

    public void setShouldDisplayCourseRegistration(int shouldDisplayCourseRegistration) {
        this.shouldDisplayCourseRegistration = shouldDisplayCourseRegistration;
    }

    public int getIndividuallyReopened() {
        return individuallyReopened;
    }

    public void setIndividuallyReopened(int individuallyReopened) {
        this.individuallyReopened = individuallyReopened;
    }

    public int getPerformanceBandId() {
        return performanceBandId;
    }

    public void setPerformanceBandId(int performanceBandId) {
        this.performanceBandId = performanceBandId;
    }

    public int getAcademicYearId() {
        return academicYearId;
    }

    public void setAcademicYearId(int academicYearId) {
        this.academicYearId = academicYearId;
    }

    public int getDivisionId() {
        return divisionId;
    }

    public void setDivisionId(int divisionId) {
        this.divisionId = divisionId;
    }

    @NonNull
    @Override
    public String toString() {
        return
                "DashboardCourseRegistration{" +
                        "start_time = '" + startTime + '\'' +
                        ",data_populated = '" + dataPopulated + '\'' +
                        ",end_time = '" + endTime + '\'' +
                        ",registrations_closed = '" + registrationsClosed + '\'' +
                        ",enrollment_status = '" + enrollmentStatus + '\'' +
                        ",current_server_time = '" + currentServerTime + '\'' +
                        ",should_display_course_registration = '" + shouldDisplayCourseRegistration + '\'' +
                        ",performance_band = '" + performanceBandId + '\'' +
                        ",academic_year_id = '" + academicYearId + '\'' +
                        ",division_id = '" + divisionId + '\'' +
						"}";
    }
}