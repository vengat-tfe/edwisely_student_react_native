package com.edwisely.core.Ui;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Typeface;
import android.util.AttributeSet;
import android.widget.TextView;

/**
 * @author Umayaeswaran
 */

/**
 * Bold Text with custom font face 'FontAssetUtils.FONT_BOLD'
 */

public class TextViewBoldRaleway extends TextView {


    public TextViewBoldRaleway(Context context) {
      super(context);
		init();
    }

    public TextViewBoldRaleway(Context context, AttributeSet attrs) {
        super(context, attrs);
		init();
    }

    public TextViewBoldRaleway(Context context, AttributeSet attrs, int defStyle) {
        super(context, attrs, defStyle);
		init();
    }

    private void init() {
		// TODO Auto-generated method stub
    	super.setTypeface(Typeface.createFromAsset(getContext().getAssets(), FontAssetUtilsRaleway.FONT_BOLD));
	}

	protected void onDraw (Canvas canvas) {
        super.onDraw(canvas);

    }

}