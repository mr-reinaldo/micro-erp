import { eq, and, isNull, asc } from 'drizzle-orm';
import type { Database } from '@/database';
import { meiosPagamento } from '@/database/schema';
import type { MeioPagamento, NewMeioPagamento } from '@/database/types';
import { nowISO } from '@/utils/date';

export class MeioPagamentoRepository {
  constructor(private db: Database) {}

  async listar(apenasAtivos = true): Promise<MeioPagamento[]> {
    const conditions = [isNull(meiosPagamento.deletedAt)];

    if (apenasAtivos) {
      conditions.push(eq(meiosPagamento.ativo, true));
    }

    return this.db
      .select()
      .from(meiosPagamento)
      .where(and(...conditions))
      .orderBy(asc(meiosPagamento.nome));
  }

  async buscarPorId(id: number): Promise<MeioPagamento | null> {
    const [meio] = await this.db
      .select()
      .from(meiosPagamento)
      .where(and(eq(meiosPagamento.id, id), isNull(meiosPagamento.deletedAt)))
      .limit(1);

    return meio ?? null;
  }

  async criar(dados: NewMeioPagamento): Promise<MeioPagamento> {
    const [novo] = await this.db
      .insert(meiosPagamento)
      .values({
        ...dados,
        createdAt: nowISO(),
        updatedAt: nowISO(),
      })
      .returning();

    return novo;
  }

  async atualizar(id: number, dados: Partial<NewMeioPagamento>): Promise<MeioPagamento | null> {
    const [atualizado] = await this.db
      .update(meiosPagamento)
      .set({
        ...dados,
        updatedAt: nowISO(),
      })
      .where(and(eq(meiosPagamento.id, id), isNull(meiosPagamento.deletedAt)))
      .returning();

    return atualizado ?? null;
  }

  async softDelete(id: number): Promise<boolean> {
    const res = await this.db
      .update(meiosPagamento)
      .set({
        ativo: false,
        deletedAt: nowISO(),
        updatedAt: nowISO(),
      })
      .where(and(eq(meiosPagamento.id, id), isNull(meiosPagamento.deletedAt)))
      .returning({ id: meiosPagamento.id });

    return res.length > 0;
  }
}
