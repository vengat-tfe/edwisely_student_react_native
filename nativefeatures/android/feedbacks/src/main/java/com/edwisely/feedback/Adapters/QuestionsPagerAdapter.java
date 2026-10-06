package com.edwisely.feedback.Adapters;

import android.content.Context;
import com.edwisely.core.utils.AppLog;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.List;

import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;
import androidx.viewpager.widget.PagerAdapter;
import com.edwisely.feedback.R;
import com.edwisely.core.pojos.QuesListPojo;

/**
 * Created by NFCUSER on 26-01-2018.
 */

public class QuestionsPagerAdapter extends PagerAdapter {

    private Context mContext;
    private List<QuesListPojo> mResources;
    public long mStartTime;
    private static final String TAG = QuestionsPagerAdapter.class.getSimpleName();

    
    public QuestionsPagerAdapter(Context mContext, List<QuesListPojo> mResources) {
        this.mContext = mContext;
        this.mResources = mResources;
    }

    public QuestionsPagerAdapter(Context mContext, List<QuesListPojo> mResources, long mStartTime) {
        this.mContext = mContext;
        this.mResources = mResources;
        this.mStartTime = mStartTime;
        AppLog.INSTANCE.d("QuestionsPagerA", "cons mResuources " + mResources.size());

    }


    @Override
    public int getCount() {
        return mResources.size();
    }

    @Override
    public boolean isViewFromObject(View view, Object object) {
        return view == ((LinearLayout) object);
    }

    @Override
    public Object instantiateItem(ViewGroup container, final int position) {
        View itemView = LayoutInflater.from(mContext).inflate(R.layout.pager_questions, container, false);
        TextView question = (TextView) itemView.findViewById(R.id.question);
        TextView type = (TextView) itemView.findViewById(R.id.position);
        type.setText((position+1)+"/"+mResources.size());
        question.setText(mResources.get(position).getQuesQuePojo().getName());
        RecyclerView layout = (RecyclerView) itemView.findViewById(R.id.add_layout);
        LinearLayoutManager manager = new LinearLayoutManager(mContext);
        layout.setLayoutManager(manager);
//        QuestionOptionsAdapter adapter = new QuestionOptionsAdapter(
//                mContext,mResources.get(position).getQuesQuePojo().getQuestionnaire_question_options(),
//                mResources.get(position).getQuestionnaire_questions_id());

            QuestionOptionsAdapter adapter = new QuestionOptionsAdapter(
                    mContext, mResources.get(position).getQuesQuePojo().getQuestionnaire_question_options(),
                    mResources.get(position).getQuestionnaire_questions_id(), mStartTime);
            adapter.mStartTime = mStartTime;
            layout.setAdapter(adapter);
            container.addView(itemView);

        return itemView;

    }

    @Override
    public void destroyItem(ViewGroup container, int position, Object object) {
        container.removeView((LinearLayout) object);
    }

}
