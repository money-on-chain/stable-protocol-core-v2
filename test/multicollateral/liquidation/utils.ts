export async function calcBucketScore(bucket: any) {
  const [bucketCoverage, bucketACAvailable, bucketCtargema] = await Promise.all([
    bucket.mocImpl.getCglb(),
    bucket.mocImpl.getTotalACavailable(),
    bucket.mocImpl.getCtargemaCA(),
  ]);
  return bucketCoverage.mul(bucketACAvailable).div(bucketCtargema);
}
