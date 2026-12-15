export type OnboardingValues = {
  name: string;
  industry: string;
  teamSize: string;
  useCase: string;
};

export type OnboardingFormProps = {
  onCreated: () => Promise<void> | void;
};
