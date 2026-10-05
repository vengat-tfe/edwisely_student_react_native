package com.edwisely.feedback.pojos;

import com.google.gson.annotations.SerializedName;

public class SemesterFeedbackQuesOptions {

	@SerializedName("name")
	private String name;

	@SerializedName("id")
	private int id;

	private boolean isSelected;

	public void setName(String name){
		this.name = name;
	}

	public String getName(){
		return name;
	}

	public void setId(int id){
		this.id = id;
	}

	public int getId(){
		return id;
	}

	public boolean isSelected() {
		return isSelected;
	}

	public void setSelected(boolean selected) {
		isSelected = selected;
	}

	@Override
 	public String toString(){
		return 
			"OptionsItem{" + 
			"name = '" + name + '\'' + 
			",id = '" + id + '\'' + 
			"}";
		}
}