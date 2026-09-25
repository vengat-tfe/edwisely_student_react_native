package com.edwisely.core.pojos;

import java.util.ArrayList;
import java.util.List;

/**
 * Created by NFCUSER on 26-01-2018.
 */

public class QuesQuePojo
{
    private String id;
    private String name;
    private String field_type;

    public String getId() { return id; }

    public void setId(String id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getField_type() {
        return field_type;
    }

    public void setField_type(String field_type) {
        this.field_type = field_type;
    }

    public String getTopics_id() {
        return topics_id;
    }

    public void setTopics_id(String topics_id) {
        this.topics_id = topics_id;
    }

    public List<QuesAnsPojo> getQuestionnaire_question_options() {
        return questionnaire_question_options;
    }

    public void setQuestionnaire_question_options(List<QuesAnsPojo> questionnaire_question_options) {
        this.questionnaire_question_options = questionnaire_question_options;
    }

    private String topics_id;
    private List<QuesAnsPojo> questionnaire_question_options=new ArrayList<>();

}
