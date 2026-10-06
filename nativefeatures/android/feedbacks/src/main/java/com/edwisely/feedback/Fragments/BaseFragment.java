package com.edwisely.feedback.Fragments;

import android.content.Context;
import android.os.Bundle;
import android.text.Editable;
import android.text.InputFilter;
import android.text.TextWatcher;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.fragment.app.Fragment;

import java.util.Locale;

import com.edwisely.core.utils.Common_Functions;
import com.edwisely.core.utils.Common_SharedPreferences;
import com.edwisely.feedback.base.BaseActivity;

/**
 * Slim base fragment for the feedback flow (analytics hook dropped).
 */
public class BaseFragment extends Fragment {

    public Context context;
    public BaseActivity baseActivity;

    Common_Functions utils;

    public Bundle bundle;

    public View onCreateView(@NonNull LayoutInflater inflater,
                             ViewGroup container, Bundle savedInstanceState) {
        context = getActivity();
        if (getActivity() instanceof BaseActivity) {
            baseActivity = (BaseActivity) getActivity();
        }
        utils = new Common_Functions(context);
        Common_SharedPreferences.init(context);
        bundle = getArguments();
        return null;
    }

    public String getText(EditText editText) {
        return editText.getText().toString().trim();
    }

    public static void setText(EditText editText, String value) {
        if (!value.isEmpty()) {
            editText.setText(value);
            editText.setSelection(value.length());
        }
    }

    public static void setFirstLetterCapital(EditText editText) {
        editText.addTextChangedListener(new TextWatcher() {
            @Override
            public void onTextChanged(CharSequence arg0, int arg1, int arg2, int arg3) {
            }

            @Override
            public void beforeTextChanged(CharSequence arg0, int arg1, int arg2, int arg3) {
            }

            @Override
            public void afterTextChanged(Editable et) {
                String s = et.toString();
                if ((!s.equals(s.toUpperCase()) && s.length() == 1)) {
                    s = s.toUpperCase();
                    editText.setText(s);
                    editText.setSelection(s.length());
                }
            }
        });
    }

    public static void addCharsLeftListener(EditText editText, TextView textView, int totalChar) {
        editText.setFilters(new InputFilter[]{new InputFilter.LengthFilter(totalChar)});
        editText.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {
            }

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {
            }

            @Override
            public void afterTextChanged(Editable s) {
                int length = editText.getText().toString().length();
                textView.setText(String.format(Locale.US, "%d characters left!", totalChar - length));
            }
        });
    }
}
