//
//  FeedBackTableVC.swift
//  FeedbacksNative — ported from the legacy iOS student app. Changes are marked PORT EDIT.
//
//  Created by Vignesh Kumar on 06/10/23.
//  Copyright © 2023 HAKATE Technologies Pvt Ltd. All rights reserved.
//

import UIKit

class FeedBackTableVC: UITableViewCell {
    
    @IBOutlet weak var mainView : UIView!
    @IBOutlet weak var lfeedbackName : UILabel!
    @IBOutlet weak var lstartTime : UILabel!
    @IBOutlet weak var lendTime : UILabel!
    @IBOutlet weak var ltotalQuestion : UILabel!
    @IBOutlet weak var bfeedback : UIButton!
    @IBOutlet weak var feedbackView_height : NSLayoutConstraint!
    @IBOutlet weak var circleView : UIView!
    
    static let identifier = "FeedBackTableVC"
    static func nib() -> UINib {
        return UINib(nibName: "FeedBackTableVC",
                     bundle: nil)
    }
    
    override func awakeFromNib() {
        super.awakeFromNib()
        
        bfeedback.layer.cornerRadius = bfeedback.frame.size.height / 2
        bfeedback.applyBrandPrimary()
//        feedbackView.layer.shadowColor = UIColor.black.withAlphaComponent(0.2).cgColor
//        feedbackView.layer.shadowOpacity = 0.4
//        feedbackView.layer.shadowOffset = .zero
//        feedbackView.layer.shadowRadius = 3
//        feedbackView.layer.shouldRasterize = true
//        feedbackView.layer.rasterizationScale = UIScreen.main.scale
        
        circleView.layer.cornerRadius = circleView.frame.size.height / 2
        
        mainView.layer.cornerRadius = 12
        mainView.layer.shadowColor = UIColor.black.withAlphaComponent(0.4).cgColor
        mainView.layer.shadowOpacity = 0.4
        mainView.layer.shadowOffset = .zero
        mainView.layer.shadowRadius = 3
        mainView.layer.shouldRasterize = true
        mainView.layer.rasterizationScale = UIScreen.main.scale
        
    }
    
    override func setSelected(_ selected: Bool, animated: Bool) {
        super.setSelected(selected, animated: animated)
        // Configure the view for the selected state
    }
    
}
