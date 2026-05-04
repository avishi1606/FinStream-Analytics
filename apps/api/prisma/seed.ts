import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { PermissionCode } from '@paymentsx/shared';

const prisma = new PrismaClient();

const ALL_PERMS = Object.values(PermissionCode);

async function main() {
  const roles = [
    {
      name: 'ADMIN',
      displayName: 'Administrator',
      permissions: ALL_PERMS,
    },
    {
      name: 'ANALYST',
      displayName: 'Analyst',
      permissions: [
        PermissionCode.UPLOAD_CREATE,
        PermissionCode.ANALYSIS_WRITE,
        PermissionCode.DICTIONARY_WRITE,
        PermissionCode.DASHBOARD_VIEW,
        PermissionCode.AI_RUN,
        PermissionCode.ALERTS_MANAGE,
      ],
    },
    {
      name: 'OPERATOR',
      displayName: 'Operator',
      permissions: [PermissionCode.UPLOAD_CREATE, PermissionCode.DASHBOARD_VIEW, PermissionCode.AI_RUN],
    },
    {
      name: 'VIEWER',
      displayName: 'Viewer',
      permissions: [PermissionCode.DASHBOARD_VIEW],
    },
  ];

  for (const r of roles) {
    await prisma.role.upsert({
      where: { name: r.name },
      create: r,
      update: { displayName: r.displayName, permissions: r.permissions },
    });
  }

  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@paymentsx.local';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'changeme_dev_only';
  const passwordHash = await argon2.hash(adminPassword);
  const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: 'ADMIN' } });

  await prisma.user.upsert({
    where: { email: adminEmail },
    create: {
      email: adminEmail,
      passwordHash,
      firstName: 'Admin',
      lastName: 'User',
      roleAssignments: { create: { roleId: adminRole.id } },
    },
    update: { passwordHash },
  });

  const dsMetabase = await prisma.dataSource.upsert({
    where: { id: 'seed_metabase' },
    create: {
      id: 'seed_metabase',
      name: 'Metabase Transactions',
      kind: 'METABASE',
      configJson: { columnMap: {} },
    },
    update: { name: 'Metabase Transactions', kind: 'METABASE' },
  });

  const dsGateway = await prisma.dataSource.upsert({
    where: { id: 'seed_gateway' },
    create: {
      id: 'seed_gateway',
      name: 'Gateway Dashboard Export',
      kind: 'GATEWAY',
      configJson: { columnMap: {} },
    },
    update: { name: 'Gateway Dashboard Export', kind: 'GATEWAY' },
  });

  const dsSettlement = await prisma.dataSource.upsert({
    where: { id: 'seed_settlement' },
    create: {
      id: 'seed_settlement',
      name: 'Settlement Export',
      kind: 'SETTLEMENT',
      configJson: { columnMap: {} },
    },
    update: { name: 'Settlement Export', kind: 'SETTLEMENT' },
  });

  const dictRows = [
    {
      dataSourceId: dsMetabase.id,
      columnName: 'transaction_id',
      dataType: 'string',
      description: 'Unique transaction identifier from Metabase export',
      isRequired: true,
      metabaseNotes: 'Often labeled as id or txn_id in raw exports',
    },
    {
      dataSourceId: dsGateway.id,
      columnName: 'gateway_reference',
      dataType: 'string',
      description: 'Gateway-side reference for reconciliation',
      isRequired: true,
      gatewayNotes: 'Naming varies by PSP; map in Data Source config',
    },
    {
      dataSourceId: dsSettlement.id,
      columnName: 'settlement_amount',
      dataType: 'number',
      description: 'Settled amount in reporting currency',
      isRequired: true,
    },
  ];

  for (const d of dictRows) {
    await prisma.dataDictionaryEntry.upsert({
      where: {
        dataSourceId_columnName: { dataSourceId: d.dataSourceId, columnName: d.columnName },
      },
      create: {
        ...d,
        exampleValues: [],
        usedByMetricIds: ['payment_acceptance_rate', 'capture_success_rate'],
      },
      update: {
        description: d.description,
        isRequired: d.isRequired,
        metabaseNotes: (d as { metabaseNotes?: string }).metabaseNotes,
        gatewayNotes: (d as { gatewayNotes?: string }).gatewayNotes,
      },
    });
  }

  const adminUser = await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } });

  const methAcceptance = await prisma.analysisMethodology.upsert({
    where: { id: 'seed_meth_acceptance' },
    create: {
      id: 'seed_meth_acceptance',
      metricKey: 'payment_acceptance_rate',
      title: 'Payment acceptance rate',
      description: 'Share of initiated payments that are successfully authorized.',
      rationale: 'Primary health KPI for checkout and gateway performance.',
      isActive: true,
    },
    update: { title: 'Payment acceptance rate', isActive: true },
  });

  const vAcceptance = await prisma.analysisVersion.upsert({
    where: { methodologyId_version: { methodologyId: methAcceptance.id, version: 1 } },
    create: {
      methodologyId: methAcceptance.id,
      version: 1,
      calculationLogic:
        'Defined in-app: numerator = authorized transactions; denominator = initiated transactions; exclusions documented in exclusionsJson.',
      formula: 'authorized_count / initiated_count',
      inputColumnsJson: { status: 'payment_status', amount: 'amount' },
      exclusionsJson: { exclude: ['test_merchants', 'voided_before_capture'] },
      thresholdsJson: { warn_below: 0.92, critical_below: 0.88 },
      examplesJson: [{ scenario: 'Holiday traffic spike', note: 'Compare to same weekday baseline' }],
      notes: 'Edit this version in Analysis Lab; future metric runs use linked MetricDefinition.aggregationJson.',
      authorId: adminUser.id,
    },
    update: {},
  });

  await prisma.analysisMethodology.update({
    where: { id: methAcceptance.id },
    data: { currentVersionId: vAcceptance.id },
  });

  const methCapture = await prisma.analysisMethodology.upsert({
    where: { id: 'seed_meth_capture' },
    create: {
      id: 'seed_meth_capture',
      metricKey: 'capture_success_rate',
      title: 'Capture / settlement success rate',
      description: 'Share of authorized payments that are successfully captured or settled.',
      rationale: 'Surfaces downstream acquiring/settlement issues after authorization.',
      isActive: true,
    },
    update: { title: 'Capture / settlement success rate', isActive: true },
  });

  const vCapture = await prisma.analysisVersion.upsert({
    where: { methodologyId_version: { methodologyId: methCapture.id, version: 1 } },
    create: {
      methodologyId: methCapture.id,
      version: 1,
      calculationLogic:
        'Defined in-app: numerator = captured or settled; denominator = authorized; gateway-specific edge cases in gatewayNotes on dictionary fields.',
      formula: 'captured_count / authorized_count',
      inputColumnsJson: { auth_status: 'authorized', capture_status: 'capture_status' },
      exclusionsJson: { exclude: ['partial_capture_pending'] },
      thresholdsJson: { warn_below: 0.97 },
      authorId: adminUser.id,
    },
    update: {},
  });

  await prisma.analysisMethodology.update({
    where: { id: methCapture.id },
    data: { currentVersionId: vCapture.id },
  });

  await prisma.metricDefinition.upsert({
    where: { id: 'seed_metric_acceptance' },
    create: {
      id: 'seed_metric_acceptance',
      methodologyId: methAcceptance.id,
      metricKey: 'payment_acceptance_rate',
      aggregationJson: { engine: 'stub_v1', op: 'ratio', num: 'authorized', den: 'initiated' },
      filtersJson: {},
      groupByJson: [],
      outputUnit: 'PERCENT',
      isActive: true,
    },
    update: { isActive: true },
  });

  await prisma.metricDefinition.upsert({
    where: { id: 'seed_metric_capture' },
    create: {
      id: 'seed_metric_capture',
      methodologyId: methCapture.id,
      metricKey: 'capture_success_rate',
      aggregationJson: { engine: 'stub_v1', op: 'ratio', num: 'captured', den: 'authorized' },
      filtersJson: {},
      groupByJson: [],
      outputUnit: 'PERCENT',
      isActive: true,
    },
    update: { isActive: true },
  });

  // eslint-disable-next-line no-console
  console.log('Seed complete. Admin:', adminEmail);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    // eslint-disable-next-line no-console
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
