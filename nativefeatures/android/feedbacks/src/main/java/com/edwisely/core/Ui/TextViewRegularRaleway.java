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
 * Bold Text with custom font face 'FontAssetUtils.FONT_REGULAR'
 */

public class TextViewRegularRaleway extends TextView {


    public TextViewRegularRaleway(Context context) {
      super(context);
		init();
    }

    public TextViewRegularRaleway(Context context, AttributeSet attrs) {
        super(context, attrs);
		init();
    }

    public TextViewRegularRaleway(Context context, AttributeSet attrs, int defStyle) {
        super(context, attrs, defStyle);
		init();
    }

    private void init() {
		// TODO Auto-generated method stub
    	super.setTypeface(Typeface.createFromAsset(getContext().getAssets(), FontAssetUtilsRaleway.FONT_REGULAR));
	}

	protected void onDraw (Canvas canvas) {
        super.onDraw(canvas);
        
       
    }

}