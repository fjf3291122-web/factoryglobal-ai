import { cn } from '@/lib/utils';

interface StepPipelineProps {
  steps: string[];
  currentStep: number;
  onStepClick?: (step: number) => void;
}

export default function StepPipeline({ steps, currentStep, onStepClick }: StepPipelineProps) {
  return (
    <div className="w-full">
      <div className="flex items-start">
        {steps.map((step, idx) => {
          const stepNum = idx + 1;
          const isActive = stepNum === currentStep;
          const isCompleted = stepNum < currentStep;
          const isClickable = onStepClick !== undefined;

          return (
            <div key={stepNum} className="flex-1 last:flex-none relative">
              <div
                className={cn(
                  'flex flex-col items-center gap-2 px-2 transition-colors',
                  isClickable && 'cursor-pointer',
                )}
                onClick={() => isClickable && onStepClick(stepNum)}
              >
                <div
                  className={cn(
                    'size-8 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 border-2 transition-all',
                    isActive && 'bg-primary border-primary text-primary-foreground',
                    isCompleted && 'bg-primary/10 border-primary/40 text-primary',
                    !isActive && !isCompleted && 'bg-card border-border text-muted-foreground',
                  )}
                >
                  {isCompleted ? '✓' : stepNum}
                </div>
                <div
                  className={cn(
                    'text-xs text-center font-medium transition-colors',
                    isActive && 'text-foreground',
                    isCompleted && 'text-primary',
                    !isActive && !isCompleted && 'text-muted-foreground',
                  )}
                >
                  {step}
                </div>
              </div>
              {stepNum < steps.length && (
                <div
                  className={cn(
                    'absolute top-4 left-1/2 w-full h-0.5 -translate-y-1/2 transition-colors',
                    isCompleted ? 'bg-primary/40' : 'bg-border',
                  )}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
