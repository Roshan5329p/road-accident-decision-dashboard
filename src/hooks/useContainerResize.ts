import { useEffect } from 'react';
import type ReactECharts from 'echarts-for-react';

/**
 * Keeps an Apache ECharts instance synchronized with both container resizes
 * (CSS Grid / Sidebar transitions) and window viewport resizes.
 */
export function useContainerResize(
  chartRef: React.RefObject<ReactECharts | null>,
  containerRef: React.RefObject<HTMLDivElement | null>
) {
  useEffect(() => {
    const resizeChart = () => {
      const instance = chartRef.current?.getEchartsInstance();
      if (instance && !instance.isDisposed()) {
        instance.resize();
      }
    };

    const observer =
      typeof ResizeObserver !== 'undefined' && containerRef.current
        ? new ResizeObserver(() => {
            requestAnimationFrame(resizeChart);
          })
        : null;

    if (observer && containerRef.current) {
      observer.observe(containerRef.current);
    }

    window.addEventListener('resize', resizeChart);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', resizeChart);
    };
  }, [chartRef, containerRef]);
}
