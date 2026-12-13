import { create } from 'zustand';

interface PdvDraftState {
  totalItensQtd: number;
  setTotalItensQtd: (qtd: number) => void;
}

export const usePdvDraftStore = create<PdvDraftState>((set) => ({
  totalItensQtd: 0,
  setTotalItensQtd: (qtd: number) => set({ totalItensQtd: qtd }),
}));
