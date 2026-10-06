//
//  semesterFeedbackQuestionListTableVC.swift
//  FeedbacksNative — ported from the legacy iOS student app. Changes are marked PORT EDIT.
//
//  Created by Vignesh Kumar on 08/02/24.
//  Copyright © 2024 HAKATE Technologies Pvt Ltd. All rights reserved.
//

import UIKit
import Cosmos
import SteppableSlider

class semesterFeedbackQuestionListTableVC: UITableViewCell {
    
    var ratingDidChange: ((Double, IndexPath) -> Void)?
    var indexPath: IndexPath!
    
    @IBOutlet weak var mainView : UIView!
    @IBOutlet weak var lquestion : UILabel!
    @IBOutlet weak var loptions : UILabel!
    @IBOutlet weak var textView : UITextView!
    @IBOutlet weak var rateView : CosmosView!
    @IBOutlet weak var Slider: SteppableSlider!
    @IBOutlet weak var lsliderCount: UILabel!
    
    @IBOutlet weak var radioCollectionView: UICollectionView!
    
    @IBOutlet weak var rateViewHeight: NSLayoutConstraint!
    @IBOutlet weak var sliderHeight: NSLayoutConstraint!
    @IBOutlet weak var textViewHeight: NSLayoutConstraint!
    @IBOutlet weak var radioCollectionViewHeight: NSLayoutConstraint!
    
    
    static let identifier = "semesterFeedbackQuestionListTableVC"
    static func nib() -> UINib {
        return UINib(nibName: "semesterFeedbackQuestionListTableVC",
                     bundle: nil)
    }
    
    override func awakeFromNib() {
        super.awakeFromNib()
        
//        radioCollectionView.register(SemesterFeedbackRadioCollectionVC.nib(), forCellWithReuseIdentifier: SemesterFeedbackRadioCollectionVC.identifier)
        
        mainView.layer.cornerRadius = 8
        mainView.layer.shadowColor = UIColor.black.withAlphaComponent(0.4).cgColor
        mainView.layer.shadowOpacity = 0.4
        mainView.layer.shadowOffset = .zero
        mainView.layer.shadowRadius = 3
        mainView.layer.shouldRasterize = true
        mainView.layer.rasterizationScale = UIScreen.main.scale
        
        rateView.didFinishTouchingCosmos = { [weak self] rating in
            guard let self = self else { return }
            self.ratingDidChange?(rating, self.indexPath)
        }
        
    }
    
    override func setSelected(_ selected: Bool, animated: Bool) {
        super.setSelected(selected, animated: animated)
        
    }
}
