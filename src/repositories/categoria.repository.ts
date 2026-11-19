import { eq, and, isNull, asc } from 'drizzle-orm';
import type { Database } from '@/database';
import { categorias, type TIPO_CATEGORIA } from '@/database/schema';
import type { Categoria, NewCategoria } from '@/database/types';
import { nowISO } from '@/utils/date';

export type TipoCategoriaEnum = (typeof TIPO_CATEGORIA)[number];

export class CategoriaRepository {
  constructor(private db: Database) {}

  async listar(tipo?: TipoCategoriaEnum): Promise<Categoria[]> {
    const conditions = [isNull(categorias.deletedAt)];

    if (tipo) {
      conditions.push(eq(categorias.tipo, tipo));
    }

    return this.db
      .select()
      .from(categorias)
      .where(and(...conditions))
      .orderBy(asc(categorias.nome));
  }

  async buscarPorId(id: number): Promise<Categoria | null> {
    const [categoria] = await this.db
      .select()
      .from(categorias)
      .where(and(eq(categorias.id, id), isNull(categorias.deletedAt)))
      .limit(1);

    return categoria ?? null;
  }

  async criar(dados: NewCategoria): Promise<Categoria> {
    const [nova] = await this.db
      .insert(categorias)
      .values({
        ...dados,
        createdAt: nowISO(),
        updatedAt: nowISO(),
      })
      .returning();

    return nova;
  }

  async atualizar(id: number, dados: Partial<NewCategoria>): Promise<Categoria | null> {
    const [atualizada] = await this.db
      .update(categorias)
      .set({
        ...dados,
        updatedAt: nowISO(),
      })
      .where(and(eq(categorias.id, id), isNull(categorias.deletedAt)))
      .returning();

    return atualizada ?? null;
  }

  async softDelete(id: number): Promise<boolean> {
    const res = await this.db
      .update(categorias)
      .set({
        deletedAt: nowISO(),
        updatedAt: nowISO(),
      })
      .where(and(eq(categorias.id, id), isNull(categorias.deletedAt)))
      .returning({ id: categorias.id });

    return res.length > 0;
  }
}
