package com.edwisely.feedback;

public interface BaseFragmentPresenter<T> {
    void init(T view, com.edwisely.feedback.base.BaseActivity baseActivity);
}