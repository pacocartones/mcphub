import React from 'react';
import type { ToolInputSchema } from '../../frontend/src/types';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('../../frontend/src/components/ui/ToggleGroup', () => ({ Switch: () => null }));
jest.mock('../../frontend/src/components/ui/Select', () => ({ Select: () => null }));

import DynamicForm from '../../frontend/src/components/ui/DynamicForm';

type Element = React.ReactElement<Record<string, unknown>>;

function elements(node: unknown): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!React.isValidElement<Record<string, unknown>>(node)) return [];
  return [node, ...elements(node.props.children)];
}

function mountForm(schema: ToolInputSchema) {
  const states: unknown[] = [];
  const onSubmit = jest.fn();
  let slot = 0;
  let mounted = false;

  jest.spyOn(React, 'useState').mockImplementation((initial?: unknown) => {
    const index = slot++;
    if (!(index in states)) states[index] = initial;
    const setter = (next: unknown) => {
      states[index] =
        typeof next === 'function' ? (next as (prev: unknown) => unknown)(states[index]) : next;
    };
    return [states[index], setter] as never;
  });
  jest.spyOn(React, 'useMemo').mockImplementation((factory) => factory());
  jest.spyOn(React, 'useEffect').mockImplementation((effect) => {
    if (!mounted) effect();
  });

  const render = () => {
    slot = 0;
    const tree = elements(DynamicForm({ schema, onSubmit, onCancel: jest.fn() }));
    mounted = true;
    return tree;
  };
  render();

  return {
    numberInputs: () => render().filter((node) => node.props.type === 'number'),
    submit: () => {
      const form = render().find((node) => node.type === 'form')!;
      (form.props.onSubmit as (event: unknown) => void)({ preventDefault: jest.fn() });
      expect(onSubmit).toHaveBeenCalledTimes(1);
      return onSubmit.mock.calls[0][0];
    },
  };
}

const type = (input: Element, value: string) =>
  (input.props.onChange as (event: unknown) => void)({ target: { value } });

afterEach(() => jest.restoreAllMocks());

describe('DynamicForm numbers', () => {
  it.each(['integer', 'number'])('does not send an optional %s left untouched', (numeric) => {
    const form = mountForm({
      type: 'object',
      properties: { open: { type: 'boolean' }, page: { type: numeric } },
      required: ['open'],
    });

    expect(form.numberInputs()[0].props.value).toBe('');
    expect(form.submit()).toEqual({ open: false });
  });

  it('does not send an optional number of a nested object left untouched', () => {
    const form = mountForm({
      type: 'object',
      properties: { paging: { type: 'object', properties: { page: { type: 'integer' } } } },
    });

    expect(form.submit()).toEqual({ paging: {} });
  });

  it.each([0, 3])('sends an optional number set to %d', (value) => {
    const form = mountForm({ type: 'object', properties: { page: { type: 'integer' } } });

    type(form.numberInputs()[0], String(value));

    expect(form.submit()).toEqual({ page: value });
  });

  it('opens a nested object whose schema has required as a boolean', () => {
    const paging = { type: 'object', required: true, properties: { page: { type: 'integer' } } };
    const form = mountForm({ type: 'object', properties: { paging } });

    expect(form.numberInputs()[0].props.value).toBe('');
  });

  it('starts required numbers at 0 and the others at their schema default', () => {
    const form = mountForm({
      type: 'object',
      properties: {
        id: { type: 'integer' },
        page: { type: 'integer', default: 1 },
        offset: { type: 'integer', default: 0 },
      },
      required: ['id'],
    });

    expect(form.submit()).toEqual({ id: 0, page: 1, offset: 0 });
  });
});
