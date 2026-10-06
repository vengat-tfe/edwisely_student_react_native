package com.edwisely.core.pojos;

/**
 * Created by NFCUSER on 26-01-2018.
 */

public class QuesAnsPojo
{
    private String id;
    private String name;
    private String is_answer;
    private String status;

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getIs_answer() {
        return is_answer;
    }

    public void setIs_answer(String is_answer) {
        this.is_answer = is_answer;
    }

    public String getQuestionnaire_questions_id() {
        return questionnaire_questions_id;
    }

    public void setQuestionnaire_questions_id(String questionnaire_questions_id) {
        this.questionnaire_questions_id = questionnaire_questions_id;
    }

    private String questionnaire_questions_id;
}
