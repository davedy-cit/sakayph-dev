// Rating Modal - Feature #9: Ratings, History & Admin
// Bidirectional rating modal: passenger rates driver, driver rates passenger

import React, { useState, useCallback } from 'react';
import { Star, Send, ThumbsUp, ThumbsDown } from 'lucide-react';
import type { RatingType } from '../../types';
import { ratingApi } from '../../services/analyticsApi';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Textarea } from '../../components/ui/Textarea';
import { useToast } from '../../contexts/ToastContext';

interface RatingModalProps {
  isOpen: boolean;
  onClose: () => void;
  rideId: string;
  ratingType: RatingType;
  rateeName: string;
  onRatingComplete: () => void;
}

const STAR_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Great',
  5: 'Excellent',
};

export const RatingModal: React.FC<RatingModalProps> = ({
  isOpen,
  onClose,
  rideId,
  ratingType,
  rateeName,
  onRatingComplete,
}) => {
  const [score, setScore] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { showToast } = useToast();

  const handleSelectStar = (value: number) => {
    setScore(value);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (score < 1 || score > 5) {
      showToast('error', 'Please select a rating between 1 and 5 stars');
      return;
    }

    setSubmitting(true);
    try {
      await ratingApi.rateRide({
        ride_id: rideId,
        rating_type: ratingType,
        rating: score,
        comment,
      });
      showToast('success', `Rated ${rateeName} ${score} star${score > 1 ? 's' : ''}`);
      onRatingComplete();
      onClose();
    } catch (error: any) {
      showToast('error', 'Failed to submit rating', error?.response?.data?.detail || error.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Rate ${rateeName}`}
      description={`How was your ${ratingType} experience?`}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <label className="text-sm font-medium text-gray-700">Your Rating</label>
          <div className="flex items-center gap-1">
            {[5, 4, 3, 2, 1].map((starValue) => (
              <button
                key={starValue}
                type="button"
                onClick={() => handleSelectStar(starValue)}
                className={`w-8 h-8 flex items-center justify-center rounded-full transition-all ${
                  score >= starValue
                    ? 'text-yellow-400 bg-yellow-100'
                    : 'text-gray-300 hover:text-yellow-400 hover:bg-yellow-50'
                }`}
              >
                <Star className="w-5 h-5 fill-current" />
              </button>
            ))}
          </div>
          {score > 0 && (
            <p className="text-sm text-gray-600">{STAR_LABELS[score]}</p>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-gray-700">Comment (optional)</label>
          <Textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share your feedback..."
            rows={3}
            maxLength={500}
          />
          <p className="text-xs text-gray-500">{comment.length}/500 characters</p>
        </div>

        <div className="flex justify-end gap-2 pt-4">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || score < 1}>
            {submitting ? 'Submitting...' : 'Submit Rating'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

RatingModal.displayName = 'RatingModal';
