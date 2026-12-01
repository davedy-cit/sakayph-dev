// Stepper Component for Multi-step Forms
import React from 'react';
import { Check } from 'lucide-react';
import { REGISTRATION_STEPS, type RegistrationStep } from '../../types';

interface StepperProps {
  currentStep: RegistrationStep;
  completedSteps?: RegistrationStep[];
  onStepClick?: (step: RegistrationStep) => void;
  steps?: typeof REGISTRATION_STEPS;
  clickable?: boolean;
}

export const Stepper: React.FC<StepperProps> = ({
  currentStep,
  completedSteps = [],
  onStepClick,
  steps = REGISTRATION_STEPS,
  clickable = false,
}) => {
  const currentStepIndex = steps.findIndex(s => s.step === currentStep);

  return (
  <div className="w-full">
    <div className="relative">
      {/* Progress line */}
      <div className="absolute top-5 left-0 right-0 h-1 bg-gray-200 z-0">
        <div
          className="h-full bg-sakay-green transition-all duration-300"
          style={{
            width: `${((currentStepIndex + 1) / steps.length) * 100}%`
          }}
        />
      </div>

      {/* Steps */}
      <div className="relative flex justify-between z-10">
        {steps.map((step, index) => {
          const isCompleted = completedSteps.includes(step.step);
          const isCurrent = step.step === currentStep;
          const isFuture = currentStepIndex < index;

          return (
            <div key={step.step} className="flex flex-col items-center w-1/6">
              <button
                type="button"
                onClick={() => clickable && onStepClick?.(step.step)}
                disabled={!clickable || isFuture}
                className={`
                  relative w-10 h-10 rounded-full flex items-center justify-center
                  transition-all duration-300
                  ${isCompleted
                    ? 'bg-sakay-green border-2 border-sakay-green text-white'
                    : isCurrent
                    ? 'bg-white border-2 border-sakay-green text-sakay-green shadow-lg'
                    : 'bg-white border-2 border-gray-200 text-gray-400'
                  }
                  ${clickable && !isFuture ? 'hover:border-sakay-green hover:text-sakay-green cursor-pointer' : 'cursor-not-allowed'}
                  ${isCompleted ? 'scale-110' : ''}
                `}
                aria-current={isCurrent ? 'step' : undefined}
                aria-label={`Step ${step.step}: ${step.title}`}
              >
                {isCompleted ? (
                  <Check className="w-5 h-5" />
                ) : (
                  <span className="font-medium text-lg">{step.step}</span>
                )}
              </button>
              <div className="mt-2 text-center w-full px-1">
                <p className={`
                  text-xs font-medium truncate
                  ${isCurrent ? 'text-sakay-green' : isCompleted ? 'text-sakay-green' : 'text-gray-400'}
                `}>
                  {step.title}
                </p>
                <p className="text-[10px] text-gray-400 truncate mt-0.5">
                  {step.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  </div>
);
};

// Vertical Stepper for mobile
export const VerticalStepper: React.FC<StepperProps> = ({
  currentStep,
  completedSteps = [],
  steps = REGISTRATION_STEPS,
}) => (
  <div className="w-full space-y-4">
    {steps.map((step, index) => {
      const isCompleted = completedSteps.includes(step.step);
      const isCurrent = step.step === currentStep;
      const isLast = index === steps.length - 1;

      return (
        <div key={step.step} className="flex gap-3 relative">
          {/* Vertical line */}
          {!isLast && (
            <div className="absolute left-5 top-10 bottom-0 w-0.5 bg-gray-200" />
          )}
          {isCompleted && !isLast && (
            <div className="absolute left-5 top-10 bottom-0 w-0.5 bg-sakay-green z-10" />
          )}

          {/* Step indicator */}
          <div className={`
            relative flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center
            transition-all duration-300 z-10
            ${isCompleted
              ? 'bg-sakay-green border-2 border-sakay-green text-white'
              : isCurrent
              ? 'bg-white border-2 border-sakay-green text-sakay-green shadow-lg'
              : 'bg-white border-2 border-gray-200 text-gray-400'
            }
          `}>
            {isCompleted ? (
              <Check className="w-5 h-5" />
            ) : (
              <span className="font-medium text-lg">{step.step}</span>
            )}
          </div>

          {/* Step content */}
          <div className="flex-1 pt-1">
            <p className={`
              font-medium text-sm
              ${isCurrent ? 'text-sakay-green' : isCompleted ? 'text-sakay-green' : 'text-gray-700'}
            `}>
              {step.title}
            </p>
            <p className="text-xs text-gray-500 mt-0.5">
              {step.description}
            </p>
          </div>
        </div>
      );
    })}
  </div>
);