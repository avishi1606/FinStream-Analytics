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
      permissions: [
        PermissionCode.UPLOAD_CREATE,
        PermissionCode.DASHBOARD_VIEW,
        PermissionCode.AI_RUN,
      ],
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

  const metabaseConfig = { columnMap: {}, dateColumn: 'created' };

  const dsMetabase = await prisma.dataSource.upsert({
    where: { id: 'seed_metabase' },
    create: {
      id: 'seed_metabase',
      name: 'Metabase Transactions',
      kind: 'METABASE',
      configJson: metabaseConfig,
    },
    update: { name: 'Metabase Transactions', kind: 'METABASE', configJson: metabaseConfig },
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

  const financialConfig = {
    columnMap: {},
    dateColumn: 'post_date',
    numeratorField: 'acquirer_fee',
    denominatorField: 'gross_amount',
  };

  const dsFinancial = await prisma.dataSource.upsert({
    where: { id: 'seed_financial_action' },
    create: {
      id: 'seed_financial_action',
      name: 'Financial Action Report',
      kind: 'SETTLEMENT',
      configJson: financialConfig,
    },
    update: {
      name: 'Financial Action Report',
      kind: 'SETTLEMENT',
      configJson: financialConfig,
    },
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
    {
      dataSourceId: dsFinancial.id,
      columnName: 'post_date',
      dataType: 'date',
      description: 'Posting date for fee % aggregation (DD/MM/YY in exports)',
      isRequired: true,
    },
    {
      dataSourceId: dsFinancial.id,
      columnName: 'acquirer_fee',
      dataType: 'number',
      description: 'Acquirer fees (signed; often negative in exports)',
      isRequired: true,
      gatewayNotes: 'Summed per post date for fee % numerator',
    },
    {
      dataSourceId: dsFinancial.id,
      columnName: 'gross_amount',
      dataType: 'number',
      description: 'Gross amount (signed sum per post date)',
      isRequired: true,
      gatewayNotes: 'Summed per post date for fee % denominator',
    },
    {
      dataSourceId: dsFinancial.id,
      columnName: 'payment_gateway',
      dataType: 'string',
      description: 'PSP tag — set at upload (Checkout, Triple A, Payabl, Nuvei)',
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
      examplesJson: [
        { scenario: 'Holiday traffic spike', note: 'Compare to same weekday baseline' },
      ],
      notes:
        'Edit this version in Analysis Lab; future metric runs use linked MetricDefinition.aggregationJson.',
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

  const metabaseAcceptanceAgg = {
    engine: 'count_ratio_v1',
    dataSourceId: dsMetabase.id,
    numerator: {
      where: { order_status: { in: ['success', 'Success', 'SUCCESS'] } },
    },
    multiplier: 100,
  };

  const metabaseCaptureAgg = {
    engine: 'count_ratio_v1',
    dataSourceId: dsMetabase.id,
    numerator: {
      where: { order_status: { in: ['success', 'Success', 'SUCCESS'] } },
    },
    denominator: {
      where: {
        order_status: {
          in: ['success', 'failed', 'Success', 'Failed', 'SUCCESS', 'FAILED', 'Cancelled'],
        },
      },
    },
    multiplier: 100,
  };

  const metabasePivotAgg = {
    engine: 'multi_status_pivot_v1',
    dataSourceId: dsMetabase.id,
    groupBy: ['payment_gateway', 'payment_method'],
    statusField: 'order_status',
    statuses: {
      success: ['success', 'Success', 'SUCCESS'],
      cancelled: ['cancelled', 'Cancelled', 'CANCELLED'],
      failed: ['failed', 'Failed', 'FAILED', 'Restricted'],
      fullRefund: ['full refund', 'Full Refund', 'full_refund'],
      partialRefund: ['partial refund', 'Partial Refund', 'partial_refund'],
    },
    rates: {
      successRate: { num: ['success'], den: ['named'] },
      refundRate: { num: ['fullRefund', 'partialRefund'], den: ['success'] },
      cancellationRate: { num: ['cancelled'], den: ['named'] },
    },
    volumeShares: {
      overall: { numerator: ['all'], denominator: ['all'] },
      success: { numerator: ['success'], denominator: ['success'] },
    },
    multiplier: 100,
    headlineRate: 'successRate',
    excludeBlankOuter: false,
  };

  await prisma.metricDefinition.upsert({
    where: { id: 'seed_metric_acceptance' },
    create: {
      id: 'seed_metric_acceptance',
      methodologyId: methAcceptance.id,
      metricKey: 'payment_acceptance_rate',
      aggregationJson: metabaseAcceptanceAgg,
      filtersJson: {},
      groupByJson: [],
      outputUnit: 'PERCENT',
      isActive: true,
    },
    update: { aggregationJson: metabaseAcceptanceAgg, isActive: true },
  });

  await prisma.metricDefinition.upsert({
    where: { id: 'seed_metric_capture' },
    create: {
      id: 'seed_metric_capture',
      methodologyId: methCapture.id,
      metricKey: 'capture_success_rate',
      aggregationJson: metabaseCaptureAgg,
      filtersJson: {},
      groupByJson: [],
      outputUnit: 'PERCENT',
      isActive: true,
    },
    update: { aggregationJson: metabaseCaptureAgg, isActive: true },
  });

  const methPerf = await prisma.analysisMethodology.upsert({
    where: { id: 'seed_meth_performance' },
    create: {
      id: 'seed_meth_performance',
      metricKey: 'payment_performance_matrix',
      title: 'Payment performance matrix',
      description: 'Gateway × method pivot of order statuses',
      isActive: true,
    },
    update: { title: 'Payment performance matrix', isActive: true },
  });

  await prisma.metricDefinition.upsert({
    where: { id: 'seed_metric_performance' },
    create: {
      id: 'seed_metric_performance',
      methodologyId: methPerf.id,
      metricKey: 'payment_performance_matrix',
      aggregationJson: metabasePivotAgg,
      filtersJson: {},
      groupByJson: ['payment_gateway', 'payment_method'],
      outputUnit: 'PERCENT',
      isActive: true,
    },
    update: { aggregationJson: metabasePivotAgg, isActive: true },
  });

  const methFeePct = await prisma.analysisMethodology.upsert({
    where: { id: 'seed_meth_gateway_fee_pct' },
    create: {
      id: 'seed_meth_gateway_fee_pct',
      metricKey: 'gateway_fee_pct_daily',
      title: 'Gateway fee % (daily)',
      description:
        'Fee percentage by post date: sum(acquirer fees) / sum(gross amount) per gateway.',
      rationale: 'Tracks acquirer cost as a share of gross volume from financial action reports.',
      isActive: true,
    },
    update: {
      title: 'Gateway fee % (daily)',
      description:
        'Fee percentage by post date: sum(acquirer fees) / sum(gross amount) per gateway.',
      isActive: true,
    },
  });

  const feePctAgg = {
    engine: 'sum_ratio_by_date_v1',
    dataSourceId: dsFinancial.id,
    numeratorField: 'acquirer_fee',
    denominatorField: 'gross_amount',
    multiplier: 100,
    valueOp: 'sum',
    groupBy: ['payment_gateway'],
    groupByDate: true,
  };

  await prisma.metricDefinition.upsert({
    where: { id: 'seed_metric_gateway_fee_pct' },
    create: {
      id: 'seed_metric_gateway_fee_pct',
      methodologyId: methFeePct.id,
      metricKey: 'gateway_fee_pct_daily',
      aggregationJson: feePctAgg,
      filtersJson: {},
      groupByJson: ['payment_gateway', 'post_date'],
      outputUnit: 'PERCENT',
      isActive: true,
    },
    update: { aggregationJson: feePctAgg, isActive: true },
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
