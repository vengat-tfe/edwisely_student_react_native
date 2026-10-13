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

public class TextViewSemiBoldRaleway extends TextView {


    public TextViewSemiBoldRaleway(Context context) {
      super(context);
		init();
    }

    public TextViewSemiBoldRaleway(Context context, AttributeSet attrs) {
        super(context, attrs);
		init();
    }

    public TextViewSemiBoldRaleway(Context context, AttributeSet attrs, int defStyle) {
        super(context, attrs, defStyle);
		init();
    }

    private void init() {
		// TODO Auto-generated method stub
    	super.setTypeface(Typeface.createFromAsset(getContext().getAssets(), FontAssetUtilsRaleway.SEMI_BOLD));
	}

	protected void onDraw (Canvas canvas) {
        super.onDraw(canvas);
        
       
    }

}