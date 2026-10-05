//
//  semesterFeedbackListTableVC.swift
//  FeedbacksNative — ported from the legacy iOS student app. Changes are marked PORT EDIT.
//
//  Created by Vignesh Kumar on 08/02/24.
//  Copyright © 2024 HAKATE Technologies Pvt Ltd. All rights reserved.
//

import UIKit

class semesterFeedbackListTableVC: UITableViewCell {
    
    @IBOutlet weak var mainView : UIView!
    @IBOutlet weak var lsubjectName : UILabel!
    @IBOutlet weak var lstates : UILabel!
    @IBOutlet weak var bstart : UIButton!
    @IBOutlet weak var bstart_height : NSLayoutConstraint!
    
    static let identifier = "semesterFeedbackListTableVC"
    static func nib() -> UINib {
        return UINib(nibName: "semesterFeedbackListTableVC",
                     bundle: nil)
    }
    
    override func awakeFromNib() {
        super.awakeFromNib()
        
        bstart.layer.cornerRadius = 16
        bstart.applyBrandPrimary()
        
        mainView.layer.cornerRadius = 8
        mainView.layer.shadowColor = UIColor.black.withAlphaComponent(0.4).cgColor
        mainView.layer.shadowOpacity = 0.4
        mainView.layer.shadowOffset = .zero
        mainView.layer.shadowRadius = 3
        mainView.layer.shouldRasterize = true
        mainView.layer.rasterizationScale = UIScreen.main.scale
        
    }
    
    override func setSelected(_ selected: Bool, animated: Bool) {
        super.setSelected(selected, animated: animated)
        
    }
}
