/**
 * Declaração de tipo para imports de arquivos .sql
 *
 * O babel-plugin-inline-import transforma:
 *   import schema from './schema.sql';
 * em:
 *   const schema = "CREATE TABLE IF NOT EXISTS...";
 *
 * Esta declaração informa ao TypeScript que imports .sql retornam strings.
 */
declare module '*.sql' {
  const content: string;
  export default content;
}
