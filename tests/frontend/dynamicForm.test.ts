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
    textInputs: () => render().filter((node) => node.props.type === 'text'),
    textarea: () => render().find((node) => node.type === 'textarea')!,
    click: (label: string) => {
      const button = render().find((node) => node.props.children === label)!;
      (button.props.onClick as () => void)();
    },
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

  it('opens and submits a nested object whose schema has required as a boolean', () => {
    const paging = { type: 'object', required: true, properties: { page: { type: 'integer' } } };
    const form = mountForm({ type: 'object', properties: { paging } });

    expect(form.numberInputs()[0].props.value).toBe('');
    expect(form.submit()).toEqual({ paging: {} });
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

describe('DynamicForm blank fields of an object', () => {
  const filter = {
    type: 'object',
    properties: {
      cursor: { type: 'string' },
      state: { type: 'string', enum: ['open', 'closed'] },
      page: { type: 'integer' },
      labels: { type: 'array', items: { type: 'string' } },
      extra: { type: 'object' },
    },
  };

  it('does not send optional fields left untouched', () => {
    const form = mountForm({ type: 'object', properties: { filter } });

    expect(form.submit()).toEqual({ filter: {} });
  });

  it('does not send a number that was typed and cleared', () => {
    const form = mountForm({ type: 'object', properties: { filter } });

    type(form.numberInputs()[0], '2');
    type(form.numberInputs()[0], '');

    expect(form.submit()).toEqual({ filter: {} });
  });

  it('sends a typed 0 and a typed space', () => {
    const form = mountForm({ type: 'object', properties: { filter } });

    type(form.numberInputs()[0], '0');
    type(form.textInputs()[0], ' ');

    expect(form.submit()).toEqual({ filter: { page: 0, cursor: ' ' } });
  });

  it('sends a required object that is empty', () => {
    const query = { type: 'object', properties: { filter }, required: ['filter'] };
    const form = mountForm({ type: 'object', properties: { query } });

    expect(form.submit()).toEqual({ query: { filter: {} } });
  });

  it('keeps a list item whose number was typed and cleared', () => {
    const item = { type: 'object', properties: { quantity: { type: 'integer' } } };
    const form = mountForm({
      type: 'object',
      properties: { items: { type: 'array', items: item } },
    });

    form.click('tool.addItem');
    type(form.numberInputs()[0], '2');
    type(form.numberInputs()[0], '');

    expect(form.submit()).toEqual({ items: [{}] });
  });

  it('sends a blank field from JSON mode that the schema does not declare', () => {
    const form = mountForm({ type: 'object', properties: { filter } });

    form.click('tool.jsonMode');
    type(form.textarea(), '{"filter":{"cursor":"","custom":""}}');
    form.click('tool.formMode');

    expect(form.submit()).toEqual({ filter: { custom: '' } });
  });

  it('leaves blank top-level fields to the caller', () => {
    const form = mountForm({ type: 'object', properties: { topic: { type: 'string' } } });

    expect(form.submit()).toEqual({ topic: '' });
  });
});
