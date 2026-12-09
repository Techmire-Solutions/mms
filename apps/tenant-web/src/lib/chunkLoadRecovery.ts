export {
  CHUNK_LOAD_ERROR_EVENT,
  CHUNK_RELOAD_STORAGE_KEY,
  CHUNK_RELOAD_THROTTLE_MS,
  cleanupLegacyServiceWorkers,
  forceRecoverFromStaleChunk,
  installChunkLoadRecovery,
  isStaleChunkLoadError,
  type CacheStorageLike,
  type ChunkLoadRecoveryDeps,
  type ServiceWorkerContainerLike,
  type SwRegistrationLike,
} from "@mms/fe-core/lib/chunkLoadRecovery";
