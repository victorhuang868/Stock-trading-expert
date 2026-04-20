import type React from 'react';
import { useState, useEffect, useCallback } from 'react';
import { Check, FileText, Minus, X } from 'lucide-react';
import { backtestApi } from '../api/backtest';
import type { ParsedApiError } from '../api/error';
import { getParsedApiError } from '../api/error';
import { ApiErrorAlert, Card, Badge, Drawer, EmptyState, Pagination, StatusDot } from '../components/common';
import type {
  BacktestResultItem,
  BacktestRunResponse,
  PerformanceMetrics,
} from '../types/backtest';

const BACKTEST_INPUT_CLASS =
  'input-surface input-focus-glow h-11 w-full rounded-xl border bg-transparent px-4 text-sm transition-all focus:outline-none disabled:cursor-not-allowed disabled:opacity-60';
const BACKTEST_COMPACT_INPUT_CLASS =
  'input-surface input-focus-glow h-10 rounded-xl border bg-transparent px-3 py-2 text-xs transition-all focus:outline-none disabled:cursor-not-allowed disabled:opacity-60';

// ============ Helpers ============

function pct(value?: number | null): string {
  if (value == null) return '--';
  return `${value.toFixed(1)}%`;
}

function price(value?: number | null): string {
  if (value == null) return '--';
  return value.toFixed(2);
}

function textValue(value?: string | null): string {
  const normalized = value?.trim();
  return normalized ? normalized : '--';
}

function outcomeBadge(outcome?: string) {
  if (!outcome) return <Badge variant="default">--</Badge>;
  switch (outcome) {
    case 'win':
      return <Badge variant="success" glow>盈利</Badge>;
    case 'loss':
      return <Badge variant="danger" glow>亏损</Badge>;
    case 'neutral':
      return <Badge variant="warning">中性</Badge>;
    default:
      return <Badge variant="default">{outcome}</Badge>;
  }
}

function statusBadge(status: string) {
  switch (status) {
    case 'completed':
      return <Badge variant="success">已完成</Badge>;
    case 'insufficient':
    case 'insufficient_data':
      return <Badge variant="warning">数据不足</Badge>;
    case 'error':
      return <Badge variant="danger">异常</Badge>;
    default:
      return <Badge variant="default">{status}</Badge>;
  }
}

function actualMovementBadge(movement?: string | null) {
  switch (movement) {
    case 'up':
      return <Badge variant="success">上涨</Badge>;
    case 'down':
      return <Badge variant="danger">下跌</Badge>;
    case 'flat':
      return <Badge variant="warning">平盘</Badge>;
    default:
      return <Badge variant="default">--</Badge>;
  }
}

function boolIcon(value?: boolean | null) {
  if (value === true) {
    return (
      <span
        className="backtest-status-chip backtest-status-chip-success"
        aria-label="yes"
      >
        <StatusDot tone="success" className="backtest-status-chip-dot" />
        <Check className="h-3.5 w-3.5" />
      </span>
    );
  }

  if (value === false) {
    return (
      <span
        className="backtest-status-chip backtest-status-chip-danger"
        aria-label="no"
      >
        <StatusDot tone="danger" className="backtest-status-chip-dot" />
        <X className="h-3.5 w-3.5" />
      </span>
    );
  }

  return (
    <span
      className="backtest-status-chip backtest-status-chip-neutral"
      aria-label="unknown"
    >
      <StatusDot tone="neutral" className="backtest-status-chip-dot" />
      <Minus className="h-3.5 w-3.5" />
    </span>
  );
}

// ============ Metric Row ============

const MetricRow: React.FC<{ label: string; value: string; accent?: boolean }> = ({ label, value, accent }) => (
  <div className="backtest-metric-row">
    <span className="label">{label}</span>
    <span className={`value ${accent ? 'accent' : ''}`}>{value}</span>
  </div>
);

const DetailMetric: React.FC<{ label: string; value: string; accent?: string }> = ({ label, value, accent }) => (
  <div className="flex items-center justify-between gap-4 border-b border-border/40 py-2 last:border-b-0">
    <span className="text-xs uppercase tracking-[0.08em] text-muted-text">{label}</span>
    <span className={`text-sm font-medium ${accent || 'text-foreground'}`}>{value}</span>
  </div>
);

const DetailTextBlock: React.FC<{ label: string; value?: string | null; tone?: 'default' | 'muted' }> = ({
  label,
  value,
  tone = 'default',
}) => (
  <div className="space-y-2">
    <div className="flex items-center justify-between gap-3">
      <span className="label-uppercase">{label}</span>
      {value?.trim() ? null : <Badge variant="default">空内容</Badge>}
    </div>
    <div className={`rounded-2xl border border-border/50 px-4 py-3 text-sm leading-6 ${
      tone === 'muted' ? 'bg-elevated/50 text-secondary-text' : 'bg-card/70 text-foreground'
    }`}>
      {textValue(value)}
    </div>
  </div>
);

const BacktestDetailDrawer: React.FC<{
  row: BacktestResultItem | null;
  isOpen: boolean;
  onClose: () => void;
}> = ({ row, isOpen, onClose }) => {
  if (!row) return null;

  const title = `${row.code}${row.stockName ? ` · ${row.stockName}` : ''}`;

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      width="max-w-3xl"
    >
      <div className="space-y-5">
        <Card variant="gradient" padding="md">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <span className="label-uppercase">回测详情</span>
              <h3 className="text-xl font-semibold text-foreground">{title}</h3>
              <p className="text-sm text-secondary-text">
                分析日期 {textValue(row.analysisDate)} · {row.evalWindowDays} 日窗口
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {statusBadge(row.evalStatus)}
              {outcomeBadge(row.outcome)}
            </div>
          </div>
        </Card>

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]">
          <div className="space-y-5">
            <Card variant="bordered" padding="md">
              <div className="mb-4 flex items-center justify-between gap-3">
                <span className="label-uppercase">AI 判断</span>
                <Badge variant="info">预测</Badge>
              </div>
              <div className="space-y-4">
                <DetailTextBlock label="趋势判断" value={row.trendPrediction} />
                <DetailTextBlock label="操作建议" value={row.operationAdvice} />
                <DetailTextBlock label="仓位建议" value={row.positionRecommendation} tone="muted" />
              </div>
            </Card>
          </div>

          <div className="space-y-5">
            <Card variant="bordered" padding="md">
              <div className="mb-4 flex items-center justify-between gap-3">
                <span className="label-uppercase">市场结果</span>
                {actualMovementBadge(row.actualMovement)}
              </div>
              <div className="space-y-1">
                <DetailMetric label="区间收益" value={pct(row.actualReturnPct)} accent={
                  row.actualReturnPct != null
                    ? row.actualReturnPct > 0
                      ? 'text-success'
                      : row.actualReturnPct < 0
                        ? 'text-danger'
                        : 'text-secondary-text'
                    : 'text-muted-text'
                } />
                <DetailMetric label="方向标签" value={textValue(row.directionExpected)} />
                <DetailMetric label="方向是否命中" value={
                  row.directionCorrect == null ? '--' : row.directionCorrect ? '是' : '否'
                } />
                <DetailMetric label="起始价" value={price(row.startPrice)} />
                <DetailMetric label="结束收盘价" value={price(row.endClose)} />
                <DetailMetric label="区间最高价" value={price(row.maxHigh)} />
                <DetailMetric label="区间最低价" value={price(row.minLow)} />
              </div>
            </Card>

            <Card variant="bordered" padding="md">
              <div className="mb-4 flex items-center justify-between gap-3">
                <span className="label-uppercase">执行回放</span>
                <Badge variant="history">模拟</Badge>
              </div>
              <div className="space-y-1">
                <DetailMetric label="模拟入场价" value={price(row.simulatedEntryPrice)} />
                <DetailMetric label="模拟出场价" value={price(row.simulatedExitPrice)} />
                <DetailMetric label="模拟收益" value={pct(row.simulatedReturnPct)} accent={
                  row.simulatedReturnPct != null
                    ? row.simulatedReturnPct > 0
                      ? 'text-success'
                      : row.simulatedReturnPct < 0
                        ? 'text-danger'
                        : 'text-secondary-text'
                    : 'text-muted-text'
                } />
                <DetailMetric label="出场原因" value={textValue(row.simulatedExitReason)} />
                <DetailMetric label="止损价" value={price(row.stopLoss)} />
                <DetailMetric label="止盈价" value={price(row.takeProfit)} />
                <DetailMetric label="是否触发止损" value={row.hitStopLoss == null ? '--' : row.hitStopLoss ? '是' : '否'} />
                <DetailMetric label="是否触发止盈" value={row.hitTakeProfit == null ? '--' : row.hitTakeProfit ? '是' : '否'} />
                <DetailMetric label="首次触发项" value={textValue(row.firstHit)} />
                <DetailMetric label="首次触发日期" value={textValue(row.firstHitDate)} />
                <DetailMetric label="首次触发用时" value={
                  row.firstHitTradingDays == null ? '--' : String(row.firstHitTradingDays)
                } />
              </div>
            </Card>
          </div>
        </div>
      </div>
    </Drawer>
  );
};

// ============ Performance Card ============

const PerformanceCard: React.FC<{ metrics: PerformanceMetrics; title: string }> = ({ metrics, title }) => (
  <Card variant="gradient" padding="md" className="animate-fade-in">
    <div className="mb-3">
      <span className="label-uppercase">{title}</span>
    </div>
    <MetricRow label="方向准确率" value={pct(metrics.directionAccuracyPct)} accent />
    <MetricRow label="胜率" value={pct(metrics.winRatePct)} accent />
    <MetricRow label="平均模拟收益" value={pct(metrics.avgSimulatedReturnPct)} />
    <MetricRow label="平均个股收益" value={pct(metrics.avgStockReturnPct)} />
    <MetricRow label="止损触发率" value={pct(metrics.stopLossTriggerRate)} />
    <MetricRow label="止盈触发率" value={pct(metrics.takeProfitTriggerRate)} />
    <MetricRow label="平均命中天数" value={metrics.avgDaysToFirstHit != null ? metrics.avgDaysToFirstHit.toFixed(1) : '--'} />
    <div className="backtest-metric-footer">
      <span className="text-xs text-muted-text">评估数</span>
      <span className="text-xs text-secondary-text font-mono">
        {Number(metrics.completedCount)} / {Number(metrics.totalEvaluations)}
      </span>
    </div>
    <div className="flex items-center justify-between">
      <span className="text-xs text-muted-text">赢 / 亏 / 平</span>
      <span className="text-xs font-mono">
        <span className="text-success">{metrics.winCount}</span>
        {' / '}
        <span className="text-danger">{metrics.lossCount}</span>
        {' / '}
        <span className="text-warning">{metrics.neutralCount}</span>
      </span>
    </div>
  </Card>
);

// ============ Run Summary ============

const RunSummary: React.FC<{ data: BacktestRunResponse }> = ({ data }) => (
  <div className="backtest-summary animate-fade-in">
    <span className="label">已处理：<span className="value">{data.processed}</span></span>
    <span className="label">已保存：<span className="value primary">{data.saved}</span></span>
    <span className="label">已完成：<span className="value success">{data.completed}</span></span>
    <span className="label">数据不足：<span className="value warning">{data.insufficient}</span></span>
    {data.errors > 0 && (
      <span className="label">错误数：<span className="value danger">{data.errors}</span></span>
    )}
  </div>
);

// ============ Main Page ============

const BacktestPage: React.FC = () => {
  // Set page title
  useEffect(() => {
    document.title = '策略回测 - DSA';
  }, []);

  // Input state
  const [codeFilter, setCodeFilter] = useState('');
  const [analysisDateFrom, setAnalysisDateFrom] = useState('');
  const [analysisDateTo, setAnalysisDateTo] = useState('');
  const [evalDays, setEvalDays] = useState('');
  const [forceRerun, setForceRerun] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [runResult, setRunResult] = useState<BacktestRunResponse | null>(null);
  const [runError, setRunError] = useState<ParsedApiError | null>(null);
  const [pageError, setPageError] = useState<ParsedApiError | null>(null);
  const [selectedResult, setSelectedResult] = useState<BacktestResultItem | null>(null);

  // Results state
  const [results, setResults] = useState<BacktestResultItem[]>([]);
  const [totalResults, setTotalResults] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [isLoadingResults, setIsLoadingResults] = useState(false);
  const pageSize = 20;

  // Performance state
  const [overallPerf, setOverallPerf] = useState<PerformanceMetrics | null>(null);
  const [stockPerf, setStockPerf] = useState<PerformanceMetrics | null>(null);
  const [isLoadingPerf, setIsLoadingPerf] = useState(false);
  const effectiveWindowDays = evalDays ? parseInt(evalDays, 10) : overallPerf?.evalWindowDays;
  const isNextDayValidation = effectiveWindowDays === 1;
  const showNextDayActualColumns = isNextDayValidation;

  // Fetch results
  const fetchResults = useCallback(async (
    page = 1,
    code?: string,
    windowDays?: number,
    startDate?: string,
    endDate?: string,
  ) => {
    setIsLoadingResults(true);
    try {
      const response = await backtestApi.getResults({
        code: code || undefined,
        evalWindowDays: windowDays,
        analysisDateFrom: startDate || undefined,
        analysisDateTo: endDate || undefined,
        page,
        limit: pageSize,
      });
      setResults(response.items);
      setTotalResults(response.total);
      setCurrentPage(response.page);
      setPageError(null);
    } catch (err) {
      console.error('Failed to fetch backtest results:', err);
      setPageError(getParsedApiError(err));
    } finally {
      setIsLoadingResults(false);
    }
  }, []);

  // Fetch performance
  const fetchPerformance = useCallback(async (
    code?: string,
    windowDays?: number,
    startDate?: string,
    endDate?: string,
  ) => {
    setIsLoadingPerf(true);
    try {
      const overall = await backtestApi.getOverallPerformance({
        evalWindowDays: windowDays,
        analysisDateFrom: startDate || undefined,
        analysisDateTo: endDate || undefined,
      });
      setOverallPerf(overall);

      if (code) {
        const stock = await backtestApi.getStockPerformance(code, {
          evalWindowDays: windowDays,
          analysisDateFrom: startDate || undefined,
          analysisDateTo: endDate || undefined,
        });
        setStockPerf(stock);
      } else {
        setStockPerf(null);
      }
      setPageError(null);
    } catch (err) {
      console.error('Failed to fetch performance:', err);
      setPageError(getParsedApiError(err));
    } finally {
      setIsLoadingPerf(false);
    }
  }, []);

  // Initial load — fetch performance first, then filter results by its window
  useEffect(() => {
    const init = async () => {
      // Get latest performance (unfiltered returns most recent summary)
      const overall = await backtestApi.getOverallPerformance();
      setOverallPerf(overall);
      // Use the summary's eval_window_days to filter results consistently
      const windowDays = overall?.evalWindowDays;
      if (windowDays && !evalDays) {
        setEvalDays(String(windowDays));
      }
      fetchResults(1, undefined, windowDays, undefined, undefined);
    };
    init();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Run backtest
  const handleRun = async () => {
    setIsRunning(true);
    setRunResult(null);
    setRunError(null);
    try {
      const code = codeFilter.trim() || undefined;
      const evalWindowDays = evalDays ? parseInt(evalDays, 10) : undefined;
      const response = await backtestApi.run({
        code,
        force: forceRerun || undefined,
        minAgeDays: forceRerun ? 0 : undefined,
        evalWindowDays,
      });
      setRunResult(response);
      // Refresh data with same eval_window_days
      fetchResults(1, codeFilter.trim() || undefined, evalWindowDays, analysisDateFrom, analysisDateTo);
      fetchPerformance(codeFilter.trim() || undefined, evalWindowDays, analysisDateFrom, analysisDateTo);
    } catch (err) {
      setRunError(getParsedApiError(err));
    } finally {
      setIsRunning(false);
    }
  };

  // Filter by code
  const handleFilter = () => {
    const code = codeFilter.trim() || undefined;
    const windowDays = evalDays ? parseInt(evalDays, 10) : undefined;
    setCurrentPage(1);
    fetchResults(1, code, windowDays, analysisDateFrom, analysisDateTo);
    fetchPerformance(code, windowDays, analysisDateFrom, analysisDateTo);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleFilter();
    }
  };

  const handleShowNextDay = () => {
    const code = codeFilter.trim() || undefined;
    setEvalDays('1');
    setCurrentPage(1);
    fetchResults(1, code, 1, analysisDateFrom, analysisDateTo);
    fetchPerformance(code, 1, analysisDateFrom, analysisDateTo);
  };

  // Pagination
  const totalPages = Math.ceil(totalResults / pageSize);
  const handlePageChange = (page: number) => {
    const windowDays = evalDays ? parseInt(evalDays, 10) : undefined;
    fetchResults(page, codeFilter.trim() || undefined, windowDays, analysisDateFrom, analysisDateTo);
  };

  return (
    <div className="min-h-full flex flex-col rounded-[1.5rem] bg-transparent">
      {/* Header */}
      <header className="flex-shrink-0 border-b border-white/5 px-3 py-3 sm:px-4">
        <div className="flex max-w-5xl flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-[1_1_220px]">
            <input
              type="text"
              value={codeFilter}
              onChange={(e) => setCodeFilter(e.target.value.toUpperCase())}
              onKeyDown={handleKeyDown}
              placeholder="按股票代码筛选（留空查看全部）"
              disabled={isRunning}
              className={BACKTEST_INPUT_CLASS}
            />
          </div>
          <button
            type="button"
            onClick={handleFilter}
            disabled={isLoadingResults}
            className="btn-secondary flex items-center gap-1.5 whitespace-nowrap"
          >
            筛选
          </button>
          <div className="flex items-center gap-2 whitespace-nowrap lg:w-40 lg:justify-between">
            <span className="text-xs text-muted-text">窗口</span>
            <input
              type="number"
              min={1}
              max={120}
              value={evalDays}
              onChange={(e) => setEvalDays(e.target.value)}
              placeholder="10"
              disabled={isRunning}
              className={`${BACKTEST_COMPACT_INPUT_CLASS} w-24 text-center tabular-nums`}
            />
          </div>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="text-xs text-muted-text">开始</span>
            <input
              type="date"
              aria-label="分析起始日期"
              value={analysisDateFrom}
              onChange={(e) => setAnalysisDateFrom(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isRunning}
              className={`${BACKTEST_COMPACT_INPUT_CLASS} w-40 text-center tabular-nums`}
            />
          </div>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="text-xs text-muted-text">结束</span>
            <input
              type="date"
              aria-label="分析结束日期"
              value={analysisDateTo}
              onChange={(e) => setAnalysisDateTo(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isRunning}
              className={`${BACKTEST_COMPACT_INPUT_CLASS} w-40 text-center tabular-nums`}
            />
          </div>
          <button
            type="button"
            onClick={handleShowNextDay}
            disabled={isLoadingResults || isLoadingPerf}
            className={`backtest-force-btn ${isNextDayValidation ? 'active' : ''}`}
          >
            <span className="dot" />
            次日验证
          </button>
          <button
            type="button"
            onClick={() => setForceRerun(!forceRerun)}
            disabled={isRunning}
            className={`backtest-force-btn ${forceRerun ? 'active' : ''}`}
          >
            <span className="dot" />
            强制重跑
          </button>
          <button
            type="button"
            onClick={handleRun}
            disabled={isRunning}
            className="btn-primary flex items-center gap-1.5 whitespace-nowrap"
          >
            {isRunning ? (
              <>
                <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                执行中...
              </>
            ) : (
              '执行回测'
            )}
          </button>
        </div>
        {runResult && (
          <div className="mt-2 max-w-4xl">
            <RunSummary data={runResult} />
          </div>
        )}
        {runError && (
          <ApiErrorAlert error={runError} className="mt-2 max-w-4xl" />
        )}
        <p className="mt-2 text-xs text-muted-text">
          {isNextDayValidation
            ? '次日验证模式会将 AI 判断与下一交易日收盘结果进行对比。'
            : '将窗口设置为 1，可查看 AI 判断与下一交易日收盘结果的对比。'}
        </p>
      </header>

      {/* Main content */}
      <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3 lg:flex-row">
        {/* Left sidebar - Performance */}
        <div className="flex max-h-[38vh] flex-col gap-3 overflow-y-auto lg:max-h-none lg:w-60 lg:flex-shrink-0">
          {isLoadingPerf ? (
            <div className="flex items-center justify-center py-8">
              <div className="backtest-spinner sm" />
            </div>
          ) : overallPerf ? (
            <PerformanceCard metrics={overallPerf} title="整体表现" />
          ) : (
            <EmptyState
              title="暂无指标数据"
              description="执行一次回测后，这里会展示组合层面的表现指标。"
              className="h-full min-h-[12rem] border-dashed bg-card/45 shadow-none"
            />
          )}

          {stockPerf && (
            <PerformanceCard metrics={stockPerf} title={`${stockPerf.code || codeFilter}`} />
          )}
        </div>

        {/* Right content - Results table */}
        <section className="min-h-0 flex-1 overflow-y-auto">
          {pageError ? (
            <ApiErrorAlert error={pageError} className="mb-3" />
          ) : null}
          {isLoadingResults ? (
            <div className="flex flex-col items-center justify-center h-64">
              <div className="backtest-spinner md" />
              <p className="mt-3 text-secondary-text text-sm">正在加载结果...</p>
            </div>
          ) : results.length === 0 ? (
            <EmptyState
              title="暂无回测结果"
              description="执行一次回测后，这里会展示历史分析的验证结果。"
              className="backtest-empty-state border-dashed"
              icon={(
                <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
              )}
            />
          ) : (
            <div className="animate-fade-in">
              <div className="backtest-table-toolbar">
                <div className="backtest-table-toolbar-meta">
                  <span className="label-uppercase">{isNextDayValidation ? '次日验证结果' : '结果列表'}</span>
                  <span className="text-xs text-secondary-text">
                    {codeFilter.trim() ? `已筛选 ${codeFilter.trim()}` : '全部股票'}
                    {evalDays ? ` · ${evalDays} 日窗口` : ''}
                    {analysisDateFrom ? ` · 从 ${analysisDateFrom}` : ''}
                    {analysisDateTo ? ` · 至 ${analysisDateTo}` : ''}
                  </span>
                </div>
                <span className="backtest-table-scroll-hint">小屏设备可横向滚动查看</span>
              </div>
              <div className="backtest-table-wrapper">
                <table className="backtest-table min-w-[920px] w-full table-fixed text-sm">
                  <colgroup>
                    <col className="w-[140px]" />
                    <col className="w-[120px]" />
                    <col className="w-[110px]" />
                    <col className="w-[150px]" />
                    <col className="w-[150px]" />
                    <col className="w-[110px]" />
                    <col className="w-[110px]" />
                  </colgroup>
                  <thead className="backtest-table-head">
                    <tr className="text-left">
                      <th className="backtest-table-head-cell">股票</th>
                      <th className="backtest-table-head-cell">分析日期</th>
                      <th className="backtest-table-head-cell">详情</th>
                      <th className="backtest-table-head-cell">
                        {showNextDayActualColumns ? '实际结果' : '区间收益'}
                      </th>
                      <th className="backtest-table-head-cell">
                        {showNextDayActualColumns ? '方向准确率' : '方向匹配'}
                      </th>
                      <th className="backtest-table-head-cell">结果</th>
                      <th className="backtest-table-head-cell">状态</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.map((row) => (
                      <tr
                        key={row.analysisHistoryId}
                        className="backtest-table-row"
                      >
                        <td className="backtest-table-cell backtest-table-code">
                          <div className="flex flex-col">
                            <span>{row.code}</span>
                            <span className="text-xs text-muted-text">{row.stockName || '--'}</span>
                          </div>
                        </td>
                        <td className="backtest-table-cell whitespace-nowrap text-secondary-text">{row.analysisDate || '--'}</td>
                        <td className="backtest-table-cell whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedResult(row)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-primary/25 bg-primary/10 px-3 text-xs font-medium text-primary transition-all hover:border-primary/40 hover:bg-primary/15 hover:text-primary"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            详情
                          </button>
                        </td>
                        <td className="backtest-table-cell whitespace-nowrap">
                          <div className="flex items-center gap-2 whitespace-nowrap">
                            {actualMovementBadge(row.actualMovement)}
                            <span className={
                              row.actualReturnPct != null
                                ? row.actualReturnPct > 0 ? 'text-success' : row.actualReturnPct < 0 ? 'text-danger' : 'text-secondary-text'
                                : 'text-muted-text'
                            }>
                              {pct(row.actualReturnPct)}
                            </span>
                          </div>
                        </td>
                        <td className="backtest-table-cell whitespace-nowrap">
                          <span className="flex items-center gap-2 whitespace-nowrap">
                            {boolIcon(row.directionCorrect)}
                            <span className="text-muted-text">{row.directionExpected || ''}</span>
                          </span>
                        </td>
                        <td className="backtest-table-cell whitespace-nowrap">{outcomeBadge(row.outcome)}</td>
                        <td className="backtest-table-cell whitespace-nowrap">{statusBadge(row.evalStatus)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="mt-4">
                <Pagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  onPageChange={handlePageChange}
                />
              </div>

              <p className="text-xs text-muted-text text-center mt-2">
                共 {totalResults} 条结果 · 第 {currentPage} / {Math.max(totalPages, 1)} 页
              </p>
            </div>
          )}
        </section>
      </main>

      <BacktestDetailDrawer
        row={selectedResult}
        isOpen={selectedResult != null}
        onClose={() => setSelectedResult(null)}
      />
    </div>
  );
};

export default BacktestPage;
