// Pakyawan Start Vote Timer Component
// Displays a countdown timer for the active start vote and handles vote submission.

import React, { useState, useEffect, useCallback } from 'react';
import { Clock, Timer, Loader2 } from 'lucide-react';
import type { StartVote, VoteChoice } from '../../types';
import { Button } from '../ui/Button';

interface PakyawanStartVoteTimerProps {
  startVote: StartVote;
  onVote?: (choice: VoteChoice) => void;
  isVoting: boolean;
  showVoteButtons?: boolean;
  myVoteChoice?: VoteChoice;
}

export const PakyawanStartVoteTimer: React.FC<PakyawanStartVoteTimerProps> = ({
  startVote,
  onVote,
  isVoting,
  showVoteButtons = true,
  myVoteChoice,
}) => {
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [timerInterval, setTimerInterval] = useState<ReturnType<typeof setInterval> | null>(null);

  // Calculate time left from expires_at
  useEffect(() => {
    if (!startVote.expires_at) {
      setTimeLeft(null);
      return;
    }

    const updateTimeLeft = () => {
      const now = new Date().getTime();
      const expires = new Date(startVote.expires_at).getTime();
      const diff = Math.max(0, Math.ceil((expires - now) / 1000));
      setTimeLeft(diff);
    };

    updateTimeLeft();

    const interval = setInterval(updateTimeLeft, 1000);
    setTimerInterval(interval);

    return () => {
      clearInterval(interval);
    };
  }, [startVote.expires_at]);

  // Format time as MM:SS
  const formatTime = (seconds: number | null): string => {
    if (seconds === null) return '--:--';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Count extensions as visual indicator
  const extensionIndicator =
    startVote.extensions_used > 0
      ? ` (extended ${startVote.extensions_used}x)`
      : '';

  return (
    <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-3">
      <div className="flex items-center gap-2">
        <Timer className="w-5 h-5 text-amber-600" />
        <span className="text-sm font-semibold text-amber-800">
          Start Vote Active{extensionIndicator}
        </span>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-sm text-gray-600">Time remaining</span>
        <span className="text-2xl font-mono font-bold text-amber-700">
          {formatTime(timeLeft)}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <Clock className="w-4 h-4 text-gray-400" />
        <span className="text-xs text-gray-500">
          Max extensions: {startVote.max_extensions}
        </span>
      </div>

      {startVote.extensions_used > 0 && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-amber-600">
            Extensions used: {startVote.extensions_used} / {startVote.max_extensions}
          </span>
        </div>
      )}

      <div className="pt-2">
        <p className="text-xs text-gray-500 mb-2">
          Vote to confirm starting the ride.
        </p>
        {startVote.accept_count !== undefined || startVote.decline_count !== undefined ? (
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="text-gray-500">Accepted</span>
            <span className="font-medium text-green-600">{startVote.accept_count ?? 0}</span>
            <span className="text-gray-500">Declined</span>
            <span className="font-medium text-red-600">{startVote.decline_count ?? 0}</span>
          </div>
        ) : null}
        {showVoteButtons && !myVoteChoice ? (
          <div className="grid grid-cols-2 gap-2">
            <Button
              onClick={() => onVote?.('accept')}
              variant="success"
              size="sm"
              disabled={isVoting}
              className="w-full"
            >
              {isVoting ? <Loader2 className="w-3 h-3 mr-1" /> : 'Accept'}
            </Button>
            <Button
              onClick={() => onVote?.('decline')}
              variant="danger"
              size="sm"
              disabled={isVoting}
              className="w-full"
            >
              {isVoting ? <Loader2 className="w-3 h-3 mr-1" /> : 'Decline'}
            </Button>
          </div>
        ) : myVoteChoice ? (
          <div className="p-2 bg-green-50 rounded border border-green-100">
            <p className="text-xs text-green-700 font-medium">
              You voted {myVoteChoice}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default PakyawanStartVoteTimer;
