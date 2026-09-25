package com.edwisely.feedback.pojos;

import androidx.annotation.NonNull;

import com.google.gson.annotations.SerializedName;

import java.util.List;

public class SemesterFeedbackQuesModel {

    @SerializedName("category_name")
    private String categoryName;

    @SerializedName("category_id")
    private int categoryId;

    @SerializedName("name")
    private String name;

    @SerializedName("options")
    private List<SemesterFeedbackQuesOptions> options;

    @SerializedName("id")
    private int id;

    @SerializedName("type")
    private int type;

    private int rating;

    public void setCategoryName(String categoryName) {
        this.categoryName = categoryName;
    }

    public String getCategoryName() {
        return categoryName;
    }

    public void setCategoryId(int categoryId) {
        this.categoryId = categoryId;
    }

    public int getCategoryId() {
        return categoryId;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getName() {
        return name;
    }

    public void setOptions(List<SemesterFeedbackQuesOptions> options) {
        this.options = options;
    }

    public List<SemesterFeedbackQuesOptions> getOptions() {
        return options;
    }

    public void setId(int id) {
        this.id = id;
    }

    public int getId() {
        return id;
    }

    public int getRating() {
        return rating;
    }

    public void setRating(int rating) {
        this.rating = rating;
    }

    public int getType() {
        return type;
    }

    public void setType(int type) {
        this.type = type;
    }

    @NonNull
    @Override
    public String toString() {
        return
                "SemesterFeedbackQuesModel{" +
                        "category_name = '" + categoryName + '\'' +
                        ",category_id = '" + categoryId + '\'' +
                        ",name = '" + name + '\'' +
                        ",type = '" + type + '\'' +
                        ",options = '" + options + '\'' +
                        ",id = '" + id + '\'' +
                        ",rating = '" + rating + '\'' +
                        "}";
    }
}