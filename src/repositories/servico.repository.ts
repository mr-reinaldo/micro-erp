import { eq, isNull, and, like, or } from 'drizzle-orm';
import type { Database } from '@/database';
import { servicos, categorias } from '@/database/schema';
import type { Servico, NewServico } from '@/database/types';
import { nowISO } from '@/utils/date';

export interface ServicoComCategoria extends Servico {
  categoriaNome?: string | null;
}

export interface ListarServicosOptions {
  categoriaId?: number;
  query?: string;
  limit?: number;
  offset?: number;
}

export class ServicoRepository {
  constructor(private readonly db: Database) {}

  async criar(data: Omit<NewServico, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>): Promise<Servico> {
    const agora = nowISO();
    const [novo] = await this.db
      .insert(servicos)
      .values({
        ...data,
        createdAt: agora,
        updatedAt: agora,
      })
      .returning();

    return novo;
  }

  async buscarPorId(id: number): Promise<ServicoComCategoria | null> {
    const [row] = await this.db
      .select({
        servico: servicos,
        categoriaNome: categorias.nome,
      })
      .from(servicos)
      .leftJoin(categorias, eq(servicos.categoriaId, categorias.id))
      .where(and(eq(servicos.id, id), isNull(servicos.deletedAt)))
      .limit(1);

    if (!row) return null;

    return {
      ...row.servico,
      categoriaNome: row.categoriaNome,
    };
  }

  async listar(options?: ListarServicosOptions): Promise<ServicoComCategoria[]> {
    const conditions = [isNull(servicos.deletedAt)];

    if (options?.categoriaId) {
      conditions.push(eq(servicos.categoriaId, options.categoriaId));
    }

    if (options?.query && options.query.trim()) {
      const termo = `%${options.query.trim()}%`;
      conditions.push(
        or(
          like(servicos.nome, termo),
          like(servicos.descricao, termo),
          like(servicos.codigoInterno, termo)
        )!
      );
    }

    const queryBuilder = this.db
      .select({
        servico: servicos,
        categoriaNome: categorias.nome,
      })
      .from(servicos)
      .leftJoin(categorias, eq(servicos.categoriaId, categorias.id))
      .where(and(...conditions))
      .orderBy(servicos.nome);

    if (options?.limit) {
      queryBuilder.limit(options.limit);
    }
    if (options?.offset) {
      queryBuilder.offset(options.offset);
    }

    const rows = await queryBuilder;

    return rows.map((r) => ({
      ...r.servico,
      categoriaNome: r.categoriaNome,
    }));
  }

  async atualizar(
    id: number,
    data: Partial<Omit<NewServico, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>>
  ): Promise<Servico> {
    const [atualizado] = await this.db
      .update(servicos)
      .set({
        ...data,
        updatedAt: nowISO(),
      })
      .where(and(eq(servicos.id, id), isNull(servicos.deletedAt)))
      .returning();

    return atualizado;
  }

  async softDelete(id: number): Promise<void> {
    await this.db
      .update(servicos)
      .set({
        deletedAt: nowISO(),
      })
      .where(eq(servicos.id, id));
  }
}
