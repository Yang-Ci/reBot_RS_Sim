// Matches NumpyMLPPolicy: double-precision accumulation, ELU and float32 output.
export function createActor(weights, shapes) {
  let offset = 0;
  const layers = shapes.map(([outputSize, inputSize]) => {
    const biasOffset = offset + outputSize * inputSize;
    const layer = {
      inputSize,
      weight: weights.subarray(offset, biasOffset),
      bias: weights.subarray(biasOffset, biasOffset + outputSize),
      output: new Float64Array(outputSize),
    };
    offset = biasOffset + outputSize;
    return layer;
  });
  if (offset !== weights.length) throw new Error('Unexpected actor weight count');
  const action = new Float32Array(layers.at(-1).output.length);

  return (observation) => {
    let input = observation;
    for (const [index, { inputSize, weight, bias, output }] of layers.entries()) {
      for (let row = 0; row < output.length; row++) {
        let value = bias[row];
        for (let col = 0; col < inputSize; col++) {
          value += weight[row * inputSize + col] * input[col];
        }
        output[row] = index < layers.length - 1 && value < 0 ? Math.expm1(value) : value;
      }
      input = output;
    }
    action.set(input);
    return action;
  };
}
