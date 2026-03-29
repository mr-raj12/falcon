export function createAlertPublisher(queue, logger = console) {
  return {
    async publishStockDepleted(item) {
      try {
        await queue.add('stock_depleted', {
          sku: item.sku,
          name: item.name
        });
      } catch (error) {
        logger.warn?.(`Failed to enqueue stock alert for "${item.sku}": ${error.message}`);
      }
    }
  };
}

export function createLoggingAlertPublisher(logger = console) {
  return {
    async publishStockDepleted(item) {
      logger.info?.(`[Alert] SKU: ${item.sku} (${item.name}) is out of stock.`);
    }
  };
}
