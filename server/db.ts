import mysql from 'mysql2/promise'

// 履歴は永続保存する: このアプリは service_checks を INSERT/SELECT するだけで、DELETE・DDL は一切行わない
export const pool = mysql.createPool({
  host: process.env.DB_HOST, port: Number(process.env.DB_PORT ?? 3306), user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME,
  connectionLimit: 5, charset: 'utf8mb4',
  // mysql2 3.26 から既定で禁止。無いと、認証キャッシュが空の MySQL 8.0(再起動の直後など)に接続できない
  allowPublicKeyRetrieval: true,
})

export async function query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [rows] = await pool.query(sql, params)
  return rows as T[]
}
