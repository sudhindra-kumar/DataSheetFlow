declare module 'convert-units' {
  namespace convert {
    type Unit = string;
  }
  function convert(value?: number): {
    from: (u: convert.Unit) => {
      to: (u: convert.Unit) => number;
    };
  };
  export = convert;
}
