import IORedis, { type RedisOptions } from "ioredis";

export type RedisClientConstructor = new (redisUrl: string, options: RedisOptions) => IORedis;

export function createRedisConnection(
  redisUrl: string,
  options: RedisOptions = {},
  RedisClient: RedisClientConstructor = IORedis,
): IORedis {
  return new RedisClient(redisUrl, {
    enableReadyCheck: true,
    maxRetriesPerRequest: null,
    ...options,
  });
}
