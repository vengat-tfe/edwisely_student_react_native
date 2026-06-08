export interface SampleItem {
  id: string;
  name: string;
  description: string;
}

export type SampleInput = Omit<SampleItem, 'id'>;

export type SampleStackParamList = {
  SampleList: undefined;
  SampleDetail: { id: string };
  /** id present = edit; absent = create. */
  SampleForm: { id?: string };
};
