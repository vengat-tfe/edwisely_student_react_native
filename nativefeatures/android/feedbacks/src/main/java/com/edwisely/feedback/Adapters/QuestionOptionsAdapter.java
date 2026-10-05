package com.edwisely.feedback.Adapters;

import android.content.Context;
import com.edwisely.core.utils.AppLog;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ImageView;
import android.widget.TextView;

import java.util.List;

import androidx.recyclerview.widget.RecyclerView;


import com.edwisely.feedback.R;
import com.edwisely.core.utils.Common_Functions;
import com.edwisely.core.pojos.QuesAnsPojo;
import com.edwisely.core.pojos.SumbitAnsPojo;
import com.edwisely.core.pojos.SumbitAnsPojo1;

/**
 * Created by NFCUSER on 26-01-2018.
 */

public class QuestionOptionsAdapter extends RecyclerView.Adapter<QuestionOptionsAdapter.ViewHolder> implements View.OnClickListener {
    Context mContext;
    List<QuesAnsPojo> list;
    private Common_Functions com;
    private String s;
    public long mStartTime = 0;

    private static final String TAG = QuestionOptionsAdapter.class.getSimpleName();

    public QuestionOptionsAdapter(Context mContext, List<QuesAnsPojo> list, String s) {
        this.mContext = mContext;
        this.list = list;
        this.s = s;
        com = new Common_Functions(mContext);
    }

    public QuestionOptionsAdapter(Context mContext, List<QuesAnsPojo> list, String s, long mStartTime) {
        this.mContext = mContext;
        this.list = list;
        this.s = s;
        com = new Common_Functions(mContext);
        this.mStartTime = mStartTime;
        com.sStart_timeInMillis = mStartTime;
      //  com.sumbitAnsList.clear();
    }


    @Override
    public ViewHolder onCreateViewHolder(ViewGroup parent, int viewType) {
        View view = LayoutInflater.from(parent.getContext()).inflate(R.layout.view_choice, parent, false);
        ViewHolder holder = new ViewHolder(view);
        holder.itemView.setOnClickListener(this);
        holder.itemView.setTag(holder);
        return holder;
    }

    @Override
    public void onBindViewHolder(ViewHolder holder, int position) {
        holder.txtChipName.setText(list.get(position).getName());

        AppLog.INSTANCE.d(TAG, "onBindViewHolder:nmnmn  " + list.get(position).getQuestionnaire_questions_id() +"  " + list.get(position).getId()
                +" status = "+ list.get(position).getStatus() +" name " + list.get(position).getName());

        if (list.get(position).getStatus() != null) {
            for (int i = 0; i < com.sumbitAnsList.size(); i++) {
                if (com.sumbitAnsList.get(i).getId().equals(s)) {
                    com.sumbitAnsList.remove(i);
                }
            }

            SumbitAnsPojo pojo = new SumbitAnsPojo();
            pojo.setId(s);
            pojo.setAnsId(list.get(position).getId());
            com.sumbitAnsList.add(pojo);
            holder.verified.setVisibility(View.VISIBLE);

            SumbitAnsPojo1 pojo1 = new SumbitAnsPojo1();
            pojo1.setId(s);
            pojo1.setmStartTime(mStartTime);

//            if(!pojo1.isFlagFirstTime()) {
            com.sEnd_timeInMillis = System.currentTimeMillis();
            pojo1.setmEndTime(com.sEnd_timeInMillis);
                pojo1.setFlagFirstTime(true);
                pojo1.setTimetaken(String.valueOf(pojo1.getmEndTime() - pojo1.getmStartTime()));
//            }
            pojo1.setAnsId(list.get(position).getId()) ;
           // pojo1.setQues_option_id(list.get(position).get);
//            AppLog.INSTANCE.d(TAG, "onBindViewHolder: after start="+ String.valueOf(pojo1.getmStartTime())
//                    +" end time="+String.valueOf(pojo1.getmEndTime())
//                    +" timetaken="+ String.valueOf(pojo1.getTimetaken()));
//            pojo1.setScreenShot(false);
            com.sumbitAnsList1.add(pojo1);
        } else {
            holder.verified.setVisibility(View.GONE);
        }

    }

    @Override
    public int getItemCount() {
        return list.size();
    }

    @Override
    public void onClick(View view) {
        try {
            ViewHolder holder = (ViewHolder) view.getTag();
            int position = holder.getAdapterPosition();
            for (int i = 0; i < list.size(); i++) {
                list.get(i).setStatus(null);
            }
            list.get(position).setStatus("1");
            com.sEnd_timeInMillis = System.currentTimeMillis() ;
//        AppLog.INSTANCE.d(TAG, "onClick: " + com.sStart_timeInMillis +"   " + com.sEnd_timeInMillis);
            AppLog.INSTANCE.d(TAG, "onClick: "+ list.get(position).getId()+"  .. " + list.get(position).getStatus());

            notifyDataSetChanged();
        } catch (Exception e) {
            e.printStackTrace();
            AppLog.INSTANCE.e("QuestionOptionsAdapter", "Exception Tracking : " + e.getMessage());
        }
    }

    public class ViewHolder extends RecyclerView.ViewHolder {
        private TextView txtChipName;
        private ImageView verified;

        public ViewHolder(View choiceView) {
            super(choiceView);
            txtChipName = (TextView) choiceView.findViewById(R.id.txtChipName);
            verified = (ImageView) choiceView.findViewById(R.id.verified);
        }
    }
}
