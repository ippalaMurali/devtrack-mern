import mongoose from 'mongoose';

export async function ensureTransactionSupport() {
  const admin = mongoose.connection.db.admin();
  const info = await admin.command({ hello: 1 });
  const isReplicaSet = Boolean(info.setName);
  const isMongos = info.msg === 'isdbgrid';
  if (!isReplicaSet && !isMongos) {
    throw new Error(
      'MongoDB transactions require a replica set or sharded cluster (mongos). ' +
        'Standalone mongod instances are not supported. Start mongod with --replSet rs0 and run rs.initiate().',
    );
  }
}
